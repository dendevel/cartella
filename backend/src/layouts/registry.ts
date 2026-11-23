// Finds the available layouts (docs/LAYOUTS.md, "Discovery and
// registration"): built-in ones shipped with Cartella and user-installed ones
// in the data folder. Scanned on every call, so a layout dropped into the
// data folder shows up without a restart; the folders are small.
import { readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import type { LayoutProblem } from '@cartella/shared';
import { builtInLayoutsDir, userLayoutsDir } from '../config.js';
import { layoutManifestSchema, LAYOUT_ID_REGEX, type LayoutManifest } from './manifest.js';

export const MANIFEST_FILE = 'layout.json';

/** The layout used when nothing else is selected. */
export const DEFAULT_LAYOUT_ID = 'cartella-classic';

export interface LoadedLayout {
  manifest: LayoutManifest;
  /** Absolute folder of the layout. */
  dir: string;
  source: 'builtIn' | 'user';
}

export interface LayoutScan {
  layouts: LoadedLayout[];
  problems: LayoutProblem[];
}

/** Reads and validates one layout folder. Throws with a readable message. */
export async function loadLayoutFolder(dir: string, folderName: string): Promise<LayoutManifest> {
  let raw: string;
  try {
    raw = await readFile(join(dir, MANIFEST_FILE), 'utf-8');
  } catch {
    throw new Error(`${MANIFEST_FILE} is missing`);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new Error(`${MANIFEST_FILE} is not valid JSON`);
  }
  const parsed = layoutManifestSchema.safeParse(json);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`${MANIFEST_FILE}: ${issue?.path.join('.') || 'manifest'}: ${issue?.message ?? 'invalid'}`);
  }
  const manifest = parsed.data;
  if (manifest.id !== folderName) {
    throw new Error(`Layout id "${manifest.id}" does not match its folder name "${folderName}"`);
  }
  const classes = [manifest.documents.cv.class, manifest.documents.coverLetter?.class].filter(
    (c): c is string => Boolean(c),
  );
  for (const cls of classes) {
    const file = join(dir, `${cls}.cls`);
    const info = await stat(file).catch(() => null);
    if (!info?.isFile()) throw new Error(`Class file ${cls}.cls is missing`);
  }
  return manifest;
}

async function scanDir(root: string, source: 'builtIn' | 'user', scan: LayoutScan): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(root);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw err;
  }
  for (const name of entries.sort()) {
    if (name.startsWith('.')) continue;
    const dir = join(root, name);
    const info = await stat(dir).catch(() => null);
    if (!info?.isDirectory()) continue;
    if (!LAYOUT_ID_REGEX.test(name)) {
      scan.problems.push({ folder: name, source, message: 'Folder name is not a valid layout id' });
      continue;
    }
    try {
      const manifest = await loadLayoutFolder(dir, name);
      if (scan.layouts.some((l) => l.manifest.id === manifest.id)) {
        scan.problems.push({ folder: name, source, message: `A built-in layout "${manifest.id}" already exists` });
        continue;
      }
      scan.layouts.push({ manifest, dir, source });
    } catch (err) {
      scan.problems.push({ folder: name, source, message: err instanceof Error ? err.message : String(err) });
    }
  }
}

/** All loadable layouts (built-in first, default layout first of all) and
 * the folders that could not be loaded. */
export async function scanLayouts(): Promise<LayoutScan> {
  const scan: LayoutScan = { layouts: [], problems: [] };
  await scanDir(builtInLayoutsDir(), 'builtIn', scan);
  await scanDir(userLayoutsDir(), 'user', scan);
  scan.layouts.sort((a, b) => Number(b.manifest.id === DEFAULT_LAYOUT_ID) - Number(a.manifest.id === DEFAULT_LAYOUT_ID));
  return scan;
}

export async function findLayout(layoutId: string): Promise<LoadedLayout | undefined> {
  return (await scanLayouts()).layouts.find((l) => l.manifest.id === layoutId);
}
