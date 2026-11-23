import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { migrateLegacyLayoutData } from '../layouts/legacyMigration.js';

let root: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'cartella-migration-test-'));
  process.env.PROFILES_DATA_DIR = join(root, 'profiles');
  process.env.THEMES_DATA_DIR = join(root, 'themes');
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

const CUSTOM_ID = '0b6a4c2e-1111-4222-8333-444455556666';

describe('migrateLegacyLayoutData', () => {
  it('moves applications and custom themes from the old layout to cartella-classic, once', async () => {
    const apps = join(root, 'profiles', 'p1', 'applications');
    await mkdir(apps, { recursive: true });
    const base = { profileId: 'p1', employer: 'Acme', position: 'Dev', language: 'de', bundles: [] };
    await writeFile(join(apps, 'a.json'), JSON.stringify({ ...base, id: 'a', layout: 'simplehipstercv', theme: 'darkhipster' }));
    await writeFile(join(apps, 'b.json'), JSON.stringify({ ...base, id: 'b', layout: 'simplehipstercv', theme: CUSTOM_ID }));
    await writeFile(join(apps, 'c.json'), JSON.stringify({ ...base, id: 'c', layout: 'other', theme: 'x' }));

    const legacyThemes = join(root, 'themes', 'simplehipstercv');
    await mkdir(legacyThemes, { recursive: true });
    await writeFile(
      join(legacyThemes, `${CUSTOM_ID}.json`),
      JSON.stringify({
        id: CUSTOM_ID,
        labelDe: 'Meins',
        labelEn: 'Mine',
        builtIn: false,
        colors: { headerblue: '#111111', timelinecolour: '#222222', cvgreen: '#333333', iconcolour: '#444444', cvred: '#555555' },
      }),
    );

    await migrateLegacyLayoutData();
    await migrateLegacyLayoutData(); // idempotent

    const read = async (file: string) => JSON.parse(await readFile(file, 'utf-8'));
    expect(await read(join(apps, 'a.json'))).toMatchObject({ layout: 'cartella-classic', theme: 'charcoal-teal' });
    expect(await read(join(apps, 'b.json'))).toMatchObject({ layout: 'cartella-classic', theme: CUSTOM_ID });
    expect(await read(join(apps, 'c.json'))).toMatchObject({ layout: 'other', theme: 'x' });

    expect(await readdir(join(root, 'themes'))).toEqual(['cartella-classic']);
    expect(await read(join(root, 'themes', 'cartella-classic', `${CUSTOM_ID}.json`))).toEqual({
      id: CUSTOM_ID,
      labelDe: 'Meins',
      labelEn: 'Mine',
      builtIn: false,
      colors: { header: '#111111', sidebar: '#222222', accent: '#333333', icons: '#444444' },
    });
  });
});
