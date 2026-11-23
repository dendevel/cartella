// Compiles Cartella documents with a layout: copies the layout's files into
// a fresh temp folder, writes the generated `main.tex` next to them and runs
// latexmk there. Layouts may come from third parties, so TeX runs without
// shell escape and may only open files inside the build folder and the TeX
// installation (docs/LAYOUTS.md, "Safety").
import { execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, isAbsolute, join, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import type { CoverLetter, CvDocument, Language, Profile, ThemeColors } from '@cartella/shared';
import { getPhoto } from '../services/photoStore.js';
import { isPdfBuffer } from '../utils/pdfValidation.js';
import { DEFAULT_LAYOUT_ID, findLayout, type LoadedLayout } from './registry.js';
import { buildCoverLetterTex, buildCvTex } from './texDocument.js';

const execFileAsync = promisify(execFile);

const LATEXMK_TIMEOUT_MS = 30_000;
/** Safety net against a layout folder that is unreasonably deep. */
const MAX_COPY_DEPTH = 4;

/** Copies regular files and folders only; symlinks are skipped so a layout
 * cannot pull arbitrary files from the host into the build folder. */
async function copyLayoutFiles(from: string, to: string, depth = 0): Promise<void> {
  if (depth > MAX_COPY_DEPTH) return;
  for (const entry of await readdir(from, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const src = join(from, entry.name);
    const dest = join(to, entry.name);
    if (entry.isDirectory()) {
      await mkdir(dest);
      await copyLayoutFiles(src, dest, depth + 1);
    } else if (entry.isFile()) {
      await copyFile(src, dest);
    }
  }
}

const SANDBOX_SETTINGS = { openin_any: 'p', openout_any: 'p', shell_escape: 'f' } as const;

/** Folder (hidden, so never clashing with layout files) holding a texmf.cnf
 * with the sandbox settings. */
const SANDBOX_CNF_DIR = '.cartella-texmf';

/** Environment for latexmk/pdflatex: kpathsea's paranoid file access and no
 * shell escape, whatever the local TeX configuration says. The settings are
 * given twice: as environment variables and in a texmf.cnf that kpathsea
 * reads before the distribution's own (TEXMFCNF with a trailing separator
 * keeps the default search path), since some TeX distributions do not take
 * them from the environment. */
function texEnvironment(workDir: string): NodeJS.ProcessEnv {
  return {
    ...process.env,
    ...SANDBOX_SETTINGS,
    TEXMFCNF: `${join(workDir, SANDBOX_CNF_DIR)}${delimiter}`,
  };
}

async function writeSandboxConfig(workDir: string): Promise<void> {
  await mkdir(join(workDir, SANDBOX_CNF_DIR));
  const lines = Object.entries(SANDBOX_SETTINGS).map(([key, value]) => `${key} = ${value}`);
  await writeFile(join(workDir, SANDBOX_CNF_DIR, 'texmf.cnf'), `${lines.join('\n')}\n`, 'utf-8');
}

/** Folders of the TeX installation (all trees in $TEXMF, and where its
 * texmf.cnf files live), resolved once per PATH: reading from these is what
 * compiling is supposed to do. */
const texTreeCache = new Map<string, Promise<string[]>>();

function texTrees(): Promise<string[]> {
  const env = process.env;
  const key = env.PATH ?? '';
  let trees = texTreeCache.get(key);
  if (!trees) {
    trees = (async () => {
      const dirs: string[] = [];
      for (const variable of ['$TEXMF', '$TEXMFCNF']) {
        const { stdout } = await execFileAsync('kpsewhich', [`-expand-path=${variable}`], { env, timeout: 10_000 });
        dirs.push(...stdout.trim().split(delimiter).filter(Boolean));
      }
      return Promise.all(dirs.map(canonical));
    })();
    trees.catch(() => texTreeCache.delete(key));
    texTreeCache.set(key, trees);
  }
  return trees;
}

async function canonical(path: string): Promise<string> {
  const real = await realpath(path).catch(() => resolve(path));
  return process.platform === 'win32' ? real.toLowerCase() : real;
}

function isInside(path: string, dir: string): boolean {
  const rel = relative(dir, path);
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/** Second line of defence behind kpathsea's paranoid mode, which not every
 * TeX distribution applies to absolute paths: the recorder file (main.fls)
 * lists every file TeX opened. Reading is allowed in the build folder and
 * the TeX installation, writing only in the build folder. Returns the first
 * offending path, or null. */
async function findForeignFileAccess(workDir: string): Promise<string | null> {
  const fls = await readFile(join(workDir, 'main.fls'), 'utf-8');
  const build = await canonical(workDir);
  const trees = await texTrees();
  let pwd = workDir;
  for (const line of fls.split(/\r?\n/)) {
    const match = /^(PWD|INPUT|OUTPUT) (.+)$/.exec(line);
    if (!match) continue;
    const [, kind, name] = match as unknown as [string, string, string];
    if (kind === 'PWD') {
      pwd = name;
      continue;
    }
    const path = await canonical(resolve(pwd, name));
    if (isInside(path, build)) continue;
    if (kind === 'INPUT' && trees.some((tree) => isInside(path, tree))) continue;
    return path;
  }
  return null;
}

/** Best-effort tail of the LaTeX log for diagnosing a failed compile. */
async function readLogTail(logPath: string): Promise<string> {
  try {
    return (await readFile(logPath, 'utf-8')).slice(-4000);
  } catch {
    return '';
  }
}

interface CompileInput {
  layout: LoadedLayout;
  tex: string;
  /** Extra files to place next to `main.tex` (name -> source path). */
  extraFiles?: Record<string, string>;
  /** Used in error messages and the temp folder name. */
  what: 'CV' | 'cover letter';
}

/** Runs latexmk in a temp folder that is always removed afterwards. The
 * thrown error may contain internal paths: HTTP routes must log it and send
 * a generic message instead. */
async function compile({ layout, tex, extraFiles, what }: CompileInput): Promise<Buffer> {
  const workDir = await mkdtemp(join(tmpdir(), 'cartella-render-'));
  const env = texEnvironment(workDir);
  try {
    await copyLayoutFiles(layout.dir, workDir);
    for (const [name, source] of Object.entries(extraFiles ?? {})) {
      await copyFile(source, join(workDir, name));
    }
    await writeFile(join(workDir, 'main.tex'), tex, 'utf-8');
    await writeSandboxConfig(workDir);

    try {
      // Relative file name: absolute temp paths can carry backslashes,
      // spaces or umlauts from the user name into TeX.
      await execFileAsync(
        'latexmk',
        ['-pdf', '-recorder', '-interaction=nonstopmode', '-halt-on-error', '-no-shell-escape', 'main.tex'],
        { cwd: workDir, timeout: LATEXMK_TIMEOUT_MS, env },
      );
    } catch (err) {
      const logExcerpt = await readLogTail(join(workDir, 'main.log'));
      const reason = err instanceof Error ? err.message : String(err);
      throw new Error(
        `latexmk failed to compile the ${what} with layout "${layout.manifest.id}"${logExcerpt ? `:\n${logExcerpt}` : ` (${reason})`}`,
      );
    }

    const foreign = await findForeignFileAccess(workDir);
    if (foreign) {
      throw new Error(
        `latexmk failed to compile the ${what} with layout "${layout.manifest.id}": it accessed a file outside the build folder and the TeX installation (${foreign})`,
      );
    }

    const pdf = await readFile(join(workDir, 'main.pdf'));
    if (!isPdfBuffer(pdf)) throw new Error('latexmk reported success but did not produce a valid PDF');
    return pdf;
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}

async function requireLayout(layoutId: string): Promise<LoadedLayout> {
  const layout = await findLayout(layoutId);
  if (!layout) throw new Error(`Unknown layout "${layoutId}"`);
  return layout;
}

/** Renders a CV to PDF with the given layout and theme colours. */
export async function renderCvToPdf(
  profile: Profile,
  cv: CvDocument,
  language: Language,
  layoutId: string,
  colors: ThemeColors,
): Promise<Buffer> {
  return renderCvWithLayout(await requireLayout(layoutId), profile, cv, language, colors);
}

/** Like `renderCvToPdf`, for a layout that is not (yet) registered, e.g. one
 * being installed. */
export async function renderCvWithLayout(
  layout: LoadedLayout,
  profile: Profile,
  cv: CvDocument,
  language: Language,
  colors: ThemeColors,
): Promise<Buffer> {
  // The photo comes only from photoStore (server-named, validated JPEG/PNG),
  // never from the client-supplied `PersonalData.photoPath`.
  const photo = layout.manifest.photo ? await getPhoto(profile.id) : null;
  const photoFileName = photo ? `photo.${photo.format}` : undefined;
  const tex = buildCvTex({ manifest: layout.manifest, profile, cv, language, colors, photoFileName });
  return compile({
    layout,
    tex,
    extraFiles: photo && photoFileName ? { [photoFileName]: photo.filePath } : undefined,
    what: 'CV',
  });
}

/** Renders a cover letter. Layouts without a cover-letter design use the
 * default layout's one, with that layout's default colours overridden by
 * any colour slots both layouts share. */
export async function renderCoverLetterToPdf(
  profile: Profile,
  coverLetter: CoverLetter,
  language: Language,
  layoutId: string,
  colors: ThemeColors,
): Promise<Buffer> {
  let layout = await requireLayout(layoutId);
  let letterColors = colors;
  if (!layout.manifest.documents.coverLetter) {
    layout = await requireLayout(DEFAULT_LAYOUT_ID);
    const defaults = layout.manifest.themes[0]?.colors ?? {};
    letterColors = Object.fromEntries(
      layout.manifest.colors.map((slot) => [slot.key, colors[slot.key] ?? defaults[slot.key] ?? '#000000']),
    );
  }
  const tex = buildCoverLetterTex({ manifest: layout.manifest, profile, coverLetter, language, colors: letterColors });
  return compile({ layout, tex, what: 'cover letter' });
}
