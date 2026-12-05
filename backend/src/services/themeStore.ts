import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { ThemeColors, ThemeDefinition } from '@cartella/shared';
import { writeJsonAtomic } from '../utils/atomicFile.js';
import { isValidUuid } from '../utils/uuid.js';
import { dataRoot } from '../config.js';

// E2: persists user-defined (`builtIn: false`) `ThemeDefinition`s, one JSON
// file per theme, nested under the layout they belong to:
// backend/data/themes/<layoutId>/<themeId>.json
//
// Deliberately its own `THEMES_DATA_DIR` env var rather than reusing
// `PROFILES_DATA_DIR` -- themes are not nested under a profile (they belong
// to a layout, see `LayoutDefinition.themes`), so sharing the profiles' data
// directory/override would be a coincidence, not a real relationship.
// Otherwise this follows the exact same conventions as the other stores:
// lazy `dataDir()` resolution (so a test's `beforeAll` can set the env var
// after this module has already been imported), atomic writes via
// `writeJsonAtomic`, and "skip an unreadable file, don't fail the whole
// listing".
function dataDir(): string {
  return process.env.THEMES_DATA_DIR ?? join(dataRoot(), 'themes');
}

// `layoutId` is never client-generated-for-a-new-path the way a `:id` UUID
// route param is (see `utils/uuid.ts`) -- it identifies one of a fixed,
// small set of *registered* layouts (`layoutRegistry.ts`'s `LAYOUTS`
// array). Every route handler that reaches this module has already resolved
// `layoutId` against that registry (`getLayout`/`isValidThemeForLayout`)
// before calling any function here, which is the real gate against an
// arbitrary/hostile `layoutId` ever reaching a filesystem path. This regex
// is a second, defense-in-depth check within the store itself, in case a
// future caller ever forgets that precondition.
const SAFE_LAYOUT_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isSafeLayoutId(layoutId: string): boolean {
  return SAFE_LAYOUT_ID_REGEX.test(layoutId);
}

function isPathWithin(baseDir: string, candidatePath: string): boolean {
  return candidatePath === baseDir || candidatePath.startsWith(`${baseDir}/`);
}

function layoutThemesDir(layoutId: string): string {
  const themesRoot = resolve(dataDir());
  const layoutDir = resolve(themesRoot, layoutId);
  if (!isPathWithin(themesRoot, layoutDir)) {
    throw new Error(`Refusing to access theme directory outside data root for layout id "${layoutId}"`);
  }
  return layoutDir;
}

function themeFilePath(layoutId: string, themeId: string): string {
  const layoutDir = layoutThemesDir(layoutId);
  const filePath = resolve(layoutDir, `${themeId}.json`);
  if (!isPathWithin(layoutDir, filePath)) {
    throw new Error(`Refusing to access theme file outside layout directory for ids "${layoutId}" / "${themeId}"`);
  }
  return filePath;
}

/** Lists every persisted custom theme for `layoutId`, regardless of how many
 * exist (0, 1, or many). A single unreadable/corrupt file is skipped rather
 * than failing the whole listing, matching `profileStore.listProfiles`. */
export async function listCustomThemes(layoutId: string): Promise<ThemeDefinition[]> {
  if (!isSafeLayoutId(layoutId)) return [];

  const dir = layoutThemesDir(layoutId);
  let fileNames: string[];
  try {
    fileNames = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const themes: ThemeDefinition[] = [];
  for (const name of fileNames.filter((n) => n.endsWith('.json'))) {
    try {
      const raw = await readFile(join(dir, name), 'utf-8');
      themes.push(JSON.parse(raw) as ThemeDefinition);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue; // deleted between readdir and readFile
      console.warn(`Skipping unreadable custom theme file ${name}:`, err);
    }
  }

  return themes;
}

export async function getCustomTheme(layoutId: string, themeId: string): Promise<ThemeDefinition | null> {
  if (!isSafeLayoutId(layoutId) || !isValidUuid(themeId)) return null;
  try {
    const raw = await readFile(themeFilePath(layoutId, themeId), 'utf-8');
    return JSON.parse(raw) as ThemeDefinition;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export interface NewCustomThemeInput {
  colors: ThemeColors;
  labelDe: string;
  labelEn: string;
}

/** Creates a new `builtIn: false` `ThemeDefinition` under `layoutId`, with a
 * freshly generated UUID -- used both for "duplicate a built-in theme" and
 * "duplicate an already-custom theme" (the caller resolves `sourceThemeId`
 * to its `colors` before calling this; this store has no notion of built-in
 * themes at all, see `layoutRegistry.ts` for where the two are merged).
 * Callers are responsible for having already validated `layoutId` against
 * the layout registry. */
export async function createCustomTheme(
  layoutId: string,
  input: NewCustomThemeInput,
): Promise<ThemeDefinition> {
  if (!isSafeLayoutId(layoutId)) {
    throw new Error(`Refusing to create a theme for unsafe layout id "${layoutId}"`);
  }

  const theme: ThemeDefinition = {
    id: randomUUID(),
    labelDe: input.labelDe,
    labelEn: input.labelEn,
    colors: input.colors,
    builtIn: false,
  };
  await writeJsonAtomic(themeFilePath(layoutId, theme.id), theme);
  return theme;
}

/** Overwrites an existing custom theme's `colors` (its `labelDe`/`labelEn`/
 * `id`/`builtIn` are left untouched). Returns `null` (rather than throwing)
 * when `themeId` is malformed or no matching custom theme file exists, so
 * route handlers can turn that into a 404. Callers are responsible for
 * having already rejected attempts to edit a `builtIn: true` theme -- this
 * store only ever sees ids of themes it itself persisted (real built-in ids
 * like `"lighthipster"` are not valid UUIDs and so never match here). */
export async function updateCustomTheme(
  layoutId: string,
  themeId: string,
  colors: ThemeColors,
): Promise<ThemeDefinition | null> {
  const existing = await getCustomTheme(layoutId, themeId);
  if (!existing) return null;

  const updated: ThemeDefinition = { ...existing, colors };
  await writeJsonAtomic(themeFilePath(layoutId, themeId), updated);
  return updated;
}

/** Deletes a custom theme. Returns `false` (rather than throwing) when
 * `themeId` is malformed or no matching custom theme file exists. */
export async function deleteCustomTheme(layoutId: string, themeId: string): Promise<boolean> {
  if (!isSafeLayoutId(layoutId) || !isValidUuid(themeId)) return false;

  try {
    await unlink(themeFilePath(layoutId, themeId));
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}
