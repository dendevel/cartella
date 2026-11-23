import { EncryptedPDFError, PDFDocument } from '@cantoo/pdf-lib';
import type { Application, BundleSourceRef, CvDocument, Profile, ThemeColors } from '@cartella/shared';
import { renderCoverLetterToPdf, renderCvToPdf } from '../layouts/render.js';
import { getAttachmentFile } from './attachmentStore.js';
import { getThemeDefinition } from './layoutRegistry.js';

// F4: merges an arbitrary `BundleSourceRef[]` (F2's implicit default bundle
// `[cv, coverLetter?]` or one of `application.bundles`) into a single PDF via
// `@cantoo/pdf-lib` (a maintained pdf-lib fork that can decrypt PDFs: many
// certificates and references are encrypted with an owner password only,
// i.e. they open without a password but carry permission flags -- plain
// pdf-lib refused to load those at all, so they silently went missing from
// every bundle). Deliberately tolerant of individual sources that don't resolve
// (missing cover letter, a dangling/foreign attachment reference, a corrupt
// attachment PDF) -- those are skipped with a server-side log line rather
// than failing the whole export, per F4's acceptance criteria. The one thing
// this function does *not* swallow is a `renderCvToPdf`/`renderCoverLetterToPdf`
// failure (a real `latexmk` compile error): those propagate to the caller
// unchanged, because their message contains an internal temp-directory path
// that only the HTTP route (routes/profiles.ts) is positioned to sanitize
// before it reaches a client.

/** Thrown when *no* source in the requested bundle could be resolved into a
 * page (empty `sources`, a cover-letter-only bundle with no cover letter, an
 * attachment-only bundle whose attachment(s) are all dangling/corrupt, ...).
 * Its message is safe to show to a client as-is -- unlike a render failure,
 * it never contains internal paths. */
export class EmptyExportError extends Error {}

/** Resolves `application.layout`/`application.theme` (both plain ids) to the
 * concrete `ThemeColors` the generators actually need (E2). Throws a plain
 * `Error` -- not `EmptyExportError` -- when either no longer resolves (e.g. a
 * custom theme that was deleted after this application started referencing
 * it): `respondWithExport` in `routes/profiles.ts` already treats any
 * non-`EmptyExportError` failure here the same way it treats a genuine
 * `latexmk` compile failure, logging the detail server-side and returning a
 * generic 500 to the client -- there is no reason to special-case this one
 * differently for what should be a rare, already-inconsistent state. */
async function resolveThemeColors(application: Application): Promise<ThemeColors> {
  const theme = await getThemeDefinition(application.layout, application.theme);
  if (!theme) {
    throw new Error(
      `Unknown theme "${application.theme}" for layout "${application.layout}" (application ${application.id})`,
    );
  }
  return theme.colors;
}

/** Why a source in a bundle didn't make it into the exported PDF. */
export type SkipReason = 'missing' | 'passwordProtected' | 'unreadable';

export interface SkippedSource {
  source: BundleSourceRef;
  reason: SkipReason;
}

export interface BundleExport {
  pdf: Buffer;
  /** Sources that were left out, in bundle order -- reported back to the
   * client so a missing document is never silent. */
  skipped: SkippedSource[];
}

/** Renders every source in `sources`, in order, and concatenates their pages
 * into a single PDF `Buffer`. `effectiveCv` is the caller's already-resolved
 * `application.cvOverride ?? profile.baseCv` (mirrors `getEffectiveCv`'s
 * calling convention used throughout applicationStore.ts/routes/profiles.ts).
 * Throws `EmptyExportError` if the result would otherwise be an empty/invalid
 * PDF; otherwise lets `renderCvToPdf`/`renderCoverLetterToPdf` errors
 * propagate as-is. */
export async function renderBundleToPdf(
  profile: Profile,
  application: Application,
  effectiveCv: CvDocument,
  sources: BundleSourceRef[],
): Promise<BundleExport> {
  const merged = await PDFDocument.create();
  const skipped: SkippedSource[] = [];
  const themeColors = await resolveThemeColors(application);

  for (const source of sources) {
    const sourceBuffer = await resolveSourceBuffer(profile, application, effectiveCv, source, themeColors);
    if (!sourceBuffer) {
      skipped.push({ source, reason: 'missing' });
      continue;
    }

    const loaded = await loadPdf(sourceBuffer);
    if (!loaded.ok) {
      // A password-protected or corrupt attachment (or, in principle, a
      // malformed generated PDF) -- skip it rather than aborting the whole
      // export, and tell the client which one it was.
      console.warn(`Skipping ${loaded.reason} PDF source (${source.kind}) during export:`, loaded.error);
      skipped.push({ source, reason: loaded.reason });
      continue;
    }
    const pages = await merged.copyPages(loaded.doc, loaded.doc.getPageIndices());
    for (const page of pages) merged.addPage(page);
  }

  if (merged.getPageCount() === 0) {
    throw new EmptyExportError('None of the sources in this bundle could be found.');
  }

  return { pdf: Buffer.from(await merged.save()), skipped };
}

type LoadResult =
  | { ok: true; doc: PDFDocument }
  | { ok: false; reason: 'passwordProtected' | 'unreadable'; error: unknown };

/** Opens a PDF for page copying. Owner-password-only encryption (the common
 * "may not be edited/printed" flag on certificates) is decrypted with the
 * empty user password; a PDF that genuinely needs a password to open can't
 * be merged and is reported as such. */
async function loadPdf(buffer: Buffer): Promise<LoadResult> {
  try {
    const doc = await PDFDocument.load(buffer, { password: '' });
    if (doc.getPageCount() === 0) {
      return { ok: false, reason: 'unreadable', error: new Error('PDF has no pages') };
    }
    return { ok: true, doc };
  } catch (error) {
    const needsPassword =
      error instanceof EncryptedPDFError || (error instanceof Error && /password/i.test(error.message));
    return { ok: false, reason: needsPassword ? 'passwordProtected' : 'unreadable', error };
  }
}

/** Resolves a single `BundleSourceRef` to its PDF bytes, or `null` if it
 * should be skipped (missing cover letter, dangling attachment reference).
 * `cv`/`coverLetter` render failures are NOT caught here -- they propagate to
 * `renderBundleToPdf`'s caller unchanged, see the module-level comment. */
async function resolveSourceBuffer(
  profile: Profile,
  application: Application,
  effectiveCv: CvDocument,
  source: BundleSourceRef,
  themeColors: ThemeColors,
): Promise<Buffer | null> {
  switch (source.kind) {
    case 'cv':
      return renderCvToPdf(profile, effectiveCv, application.language, application.layout, themeColors);
    case 'coverLetter':
      if (!application.coverLetter) {
        // C2: an application without a cover letter remains fully
        // functional -- exporting it must not fail just because a bundle
        // (or the implicit default bundle) references one.
        console.warn(
          `Skipping 'coverLetter' source for application ${application.id}: no cover letter exists.`,
        );
        return null;
      }
      return renderCoverLetterToPdf(profile, application.coverLetter, application.language, application.layout, themeColors);
    case 'attachment': {
      const result = await getAttachmentFile(profile.id, source.attachmentId);
      if (!result) {
        // Dangling reference: the attachment was deleted after the bundle
        // was saved (updateBundles only validates at write time, see
        // applicationStore.ts). Skip rather than fail the whole export.
        console.warn(
          `Skipping dangling attachment reference ${source.attachmentId} for application ${application.id}.`,
        );
        return null;
      }
      return result.buffer;
    }
    default: {
      const _exhaustive: never = source;
      return _exhaustive;
    }
  }
}

/** Ensures a user- or default-supplied filename ends in `.pdf` (case
 * insensitively) and is never empty, for both F3 (`bundle.outputFileName`)
 * and the implicit default bundle's derived name. */
export function ensurePdfFileName(fileName: string): string {
  const trimmed = fileName.trim();
  const base = trimmed === '' ? 'dokument' : trimmed;
  return base.toLowerCase().endsWith('.pdf') ? base : `${base}.pdf`;
}

/** `/` and `\` have no meaning in a `Content-Disposition` filename but read
 * as (confusing, possibly misleading) path separators to a user -- replaced
 * with `-` for the implicit default bundle's derived name. Does not need
 * `texEscape` (this never becomes `.tex` content) or path-traversal handling
 * (never used to build a filesystem path, only an HTTP response header via
 * `contentDispositionHeader`, which already neutralizes CR/LF/quotes). */
function sanitizeFileNameComponent(value: string): string {
  return value.trim().replace(/[\\/]+/g, '-');
}

/** Default `outputFileName` for the implicit `GET .../export` bundle, which
 * has no `DocumentBundle` object (and thus no user-chosen `outputFileName`)
 * to draw from -- derived from `employer`/`position` as a pragmatic,
 * recognizable default. */
export function defaultExportFileName(application: Application): string {
  const employer = sanitizeFileNameComponent(application.employer) || 'Bewerbung';
  const position = sanitizeFileNameComponent(application.position);
  return ensurePdfFileName(position ? `${employer} - ${position}` : employer);
}
