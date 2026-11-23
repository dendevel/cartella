// One-time move of data created before the layout interface existed.
// Applications and custom themes used to reference the layout
// "simplehipstercv", whose look now lives on as "cartella-classic"; its seven
// theme presets map one-to-one, and its four visible colour keys map to the
// new layout's colour slots. Runs at server start and only touches files
// that still reference the old layout, so running it again does nothing.
import { readdir, readFile, rmdir, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Application, ThemeDefinition } from '@cartella/shared';
import { dataRoot } from '../config.js';
import { writeJsonAtomic } from '../utils/atomicFile.js';

const LEGACY_LAYOUT_ID = 'simplehipstercv';
const NEW_LAYOUT_ID = 'cartella-classic';

const THEME_IDS: Record<string, string> = {
  lighthipster: 'classic-grey',
  darkhipster: 'charcoal-teal',
  pastel: 'sage',
  allblack: 'black-white',
  grey: 'navy',
  verylight: 'light-airy',
  withoutsidebar: 'no-sidebar',
};

const COLOR_KEYS: Record<string, string> = {
  headerblue: 'header',
  timelinecolour: 'sidebar',
  cvgreen: 'accent',
  iconcolour: 'icons',
};

function profilesDir(): string {
  return process.env.PROFILES_DATA_DIR ?? join(dataRoot(), 'profiles');
}

function themesDir(): string {
  return process.env.THEMES_DATA_DIR ?? join(dataRoot(), 'themes');
}

async function listJson(dir: string): Promise<string[]> {
  try {
    return (await readdir(dir)).filter((name) => name.endsWith('.json')).map((name) => join(dir, name));
  } catch (err) {
    // ENOTDIR: profiles/ also holds the `<profileId>.json` files themselves,
    // whose "applications" subfolder can't exist.
    const code = (err as NodeJS.ErrnoException).code;
    if (code === 'ENOENT' || code === 'ENOTDIR') return [];
    throw err;
  }
}

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(file, 'utf-8')) as T;
  } catch {
    return null;
  }
}

async function migrateApplications(): Promise<number> {
  let count = 0;
  let profileIds: string[] = [];
  try {
    profileIds = await readdir(profilesDir());
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  for (const profileId of profileIds) {
    for (const file of await listJson(join(profilesDir(), profileId, 'applications'))) {
      const application = await readJson<Application>(file);
      if (!application || application.layout !== LEGACY_LAYOUT_ID) continue;
      // Custom theme ids (UUIDs) stay the same; their files move below.
      await writeJsonAtomic(file, {
        ...application,
        layout: NEW_LAYOUT_ID,
        theme: THEME_IDS[application.theme] ?? application.theme,
      });
      count++;
    }
  }
  return count;
}

async function migrateCustomThemes(): Promise<number> {
  const legacyDir = join(themesDir(), LEGACY_LAYOUT_ID);
  let count = 0;
  for (const file of await listJson(legacyDir)) {
    const theme = await readJson<ThemeDefinition>(file);
    if (!theme) continue;
    const colors: Record<string, string> = {};
    for (const [oldKey, newKey] of Object.entries(COLOR_KEYS)) {
      const value = theme.colors?.[oldKey];
      if (typeof value === 'string') colors[newKey] = value;
    }
    await writeJsonAtomic(join(themesDir(), NEW_LAYOUT_ID, `${theme.id}.json`), { ...theme, colors });
    await unlink(file);
    count++;
  }
  await rmdir(legacyDir).catch(() => undefined);
  return count;
}

/** Moves legacy applications and custom themes to the new layout. Never
 * throws: a failure is logged and the app starts anyway. */
export async function migrateLegacyLayoutData(): Promise<void> {
  try {
    const themes = await migrateCustomThemes();
    const applications = await migrateApplications();
    if (themes || applications) {
      console.log(`Moved ${applications} application(s) and ${themes} custom theme(s) to the layout "${NEW_LAYOUT_ID}".`);
    }
  } catch (err) {
    console.error('Moving data to the new layout failed:', err);
  }
}
