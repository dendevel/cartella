// Installing and removing user layouts (docs/LAYOUTS.md, "Discovery and
// registration"). An installed layout is a validated, extracted copy of a
// .zip in `<data dir>/layouts/<id>/`.
import { randomUUID } from 'node:crypto';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, posix } from 'node:path';
import { unzipSync } from 'fflate';
import type { Language } from '@cartella/shared';
import { userLayoutsDir } from '../config.js';
import { sampleCv, samplePersonalData } from '../fixtures/sampleCv.js';
import { loadLayoutFolder, MANIFEST_FILE, scanLayouts, type LoadedLayout } from './registry.js';
import { renderCvWithLayout } from './render.js';

export const MAX_LAYOUT_ZIP_BYTES = 10 * 1024 * 1024;
const MAX_FILES = 200;
const MAX_UNPACKED_BYTES = 30 * 1024 * 1024;
const MAX_DEPTH = 4;

/** A problem with the uploaded layout that the user can fix; its message is
 * safe to show. */
export class LayoutInstallError extends Error {}

/** Maps zip entries to safe relative paths inside the layout folder. Accepts
 * either the layout files at the top level or inside one top-level folder. */
function layoutEntries(files: Record<string, Uint8Array>): Map<string, Uint8Array> {
  const entries = Object.entries(files).filter(([name]) => !name.endsWith('/') && !name.startsWith('__MACOSX/'));
  if (entries.length === 0) throw new LayoutInstallError('The zip file is empty.');
  if (entries.length > MAX_FILES) throw new LayoutInstallError(`A layout may contain at most ${MAX_FILES} files.`);

  let prefix = '';
  if (!entries.some(([name]) => name === MANIFEST_FILE)) {
    const manifest = entries.find(([name]) => /^[^/]+\/layout\.json$/.test(name));
    if (!manifest) throw new LayoutInstallError(`The zip file contains no ${MANIFEST_FILE}.`);
    prefix = manifest[0].slice(0, -MANIFEST_FILE.length);
  }

  const result = new Map<string, Uint8Array>();
  let total = 0;
  for (const [name, data] of entries) {
    if (!name.startsWith(prefix)) continue;
    const relative = name.slice(prefix.length);
    const normalized = posix.normalize(relative);
    const parts = normalized.split('/');
    if (
      relative.includes('\\') ||
      normalized.startsWith('/') ||
      normalized.startsWith('..') ||
      parts.length > MAX_DEPTH ||
      parts.some((p) => p === '' || p === '.' || p === '..' || p.startsWith('.'))
    ) {
      throw new LayoutInstallError(`Invalid file name in the zip file: ${name}`);
    }
    total += data.byteLength;
    if (total > MAX_UNPACKED_BYTES) throw new LayoutInstallError('The layout is too large.');
    result.set(normalized, data);
  }
  return result;
}

function firstLatexError(message: string): string {
  const line = message.split('\n').find((l) => l.startsWith('! '));
  return line ? line.slice(2).trim() : 'see the server log for details';
}

/** Validates, test-renders and installs a layout from a .zip. Replaces an
 * installed user layout with the same id. Returns the installed layout id. */
export async function installLayoutFromZip(zip: Buffer, language: Language = 'de'): Promise<string> {
  let files: Record<string, Uint8Array>;
  let declared = 0;
  try {
    files = unzipSync(new Uint8Array(zip), {
      // Checked before inflating, against the sizes the zip declares.
      filter: (file) => {
        declared += file.originalSize;
        if (declared > MAX_UNPACKED_BYTES) throw new LayoutInstallError('The layout is too large.');
        return true;
      },
    });
  } catch (err) {
    if (err instanceof LayoutInstallError) throw err;
    throw new LayoutInstallError('The file is not a valid zip file.');
  }
  const entries = layoutEntries(files);

  // Staged inside the target folder so the final rename stays on one disk.
  const root = userLayoutsDir();
  await mkdir(root, { recursive: true });
  const staging = join(root, `.staging-${randomUUID()}`);
  try {
    for (const [name, data] of entries) {
      const target = join(staging, name);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, data);
    }

    let manifestId: string;
    try {
      const raw = JSON.parse(Buffer.from(entries.get(MANIFEST_FILE) ?? []).toString('utf-8')) as { id?: unknown };
      manifestId = typeof raw.id === 'string' ? raw.id : '';
    } catch {
      throw new LayoutInstallError(`${MANIFEST_FILE} is not valid JSON.`);
    }
    let layout: LoadedLayout;
    try {
      layout = { manifest: await loadLayoutFolder(staging, manifestId), dir: staging, source: 'user' };
    } catch (err) {
      throw new LayoutInstallError(err instanceof Error ? err.message : String(err));
    }

    const { layouts } = await scanLayouts();
    if (layouts.some((l) => l.source === 'builtIn' && l.manifest.id === layout.manifest.id)) {
      throw new LayoutInstallError(`"${layout.manifest.id}" is the id of a built-in layout.`);
    }

    // A layout that cannot render the sample CV would only fail later.
    try {
      await renderCvWithLayout(
        layout,
        { id: 'sample', displayName: '', personalData: samplePersonalData, baseCv: sampleCv, createdAt: '', updatedAt: '' },
        sampleCv,
        language,
        layout.manifest.themes[0]?.colors ?? {},
      );
    } catch (err) {
      console.error('Test render of uploaded layout failed:', err);
      throw new LayoutInstallError(
        `The layout could not render the sample CV (${firstLatexError(err instanceof Error ? err.message : '')}).`,
      );
    }

    const target = join(root, layout.manifest.id);
    await rm(target, { recursive: true, force: true });
    await rename(staging, target);
    return layout.manifest.id;
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}

/** Removes an installed user layout. Returns false if there is none. */
export async function removeUserLayout(layoutId: string): Promise<boolean> {
  const { layouts } = await scanLayouts();
  const layout = layouts.find((l) => l.manifest.id === layoutId && l.source === 'user');
  if (!layout) return false;
  await rm(layout.dir, { recursive: true, force: true });
  return true;
}
