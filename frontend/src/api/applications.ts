import type {
  Application,
  BundleSourceRef,
  CoverLetter,
  CvDocument,
  DocumentBundle,
  DocumentSourcesSummary,
  Language,
} from '@cartella/shared';
import { t } from '../i18n/index.js';
import { localizeServerError } from '../i18n/serverErrors.js';

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ? localizeServerError(body.error) : fallback;
  } catch {
    return fallback;
  }
}

export interface NewApplicationInput {
  employer: string;
  position: string;
  language: Language;
  /** E1: optional override of the backend's default layout/theme, chosen via
   * `LayoutPicker`. Omitted entirely when the user leaves the picker at its
   * loaded default, so the backend's existing defaulting behaviour is
   * unaffected either way. */
  layout?: string;
  theme?: string;
}

export async function createApplication(profileId: string, input: NewApplicationInput): Promise<Application> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/applications`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.createApplication', { status: res.status })));
  }
  return (await res.json()) as Application;
}

export async function getApplication(profileId: string, applicationId: string): Promise<Application> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}`,
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadApplication', { status: res.status })));
  }
  return (await res.json()) as Application;
}

export async function listApplications(profileId: string): Promise<Application[]> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(profileId)}/applications`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadApplications', { status: res.status })));
  }
  return (await res.json()) as Application[];
}

export type ApplicationDetailsInput = Partial<Pick<Application, 'employer' | 'position' | 'language' | 'layout' | 'theme'>> & {
  /** true marks the CV step as done, false undoes it. */
  cvReviewed?: boolean;
  /** true skips the optional cover letter step, false undoes it. */
  coverLetterSkipped?: boolean;
};

export async function updateApplication(
  profileId: string,
  applicationId: string,
  input: ApplicationDetailsInput,
): Promise<Application> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveApplication', { status: res.status })));
  }
  return (await res.json()) as Application;
}

export async function deleteApplication(profileId: string, applicationId: string): Promise<void> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.deleteApplication', { status: res.status })));
  }
}

export async function saveCoverLetter(
  profileId: string,
  applicationId: string,
  coverLetter: CoverLetter,
): Promise<CoverLetter> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/cover-letter`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(coverLetter),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveCoverLetter', { status: res.status })));
  }
  return (await res.json()) as CoverLetter;
}

export async function deleteCoverLetter(profileId: string, applicationId: string): Promise<void> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/cover-letter`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.removeCoverLetter', { status: res.status })));
  }
}

// C3: per-application CV override. `cvOverride ?? profile.baseCv` is the
// "effective" CV shown/edited for a given application.

function cvOverrideUrl(profileId: string, applicationId: string): string {
  return `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/cv-override`;
}

export async function getEffectiveCv(profileId: string, applicationId: string): Promise<CvDocument> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/effective-cv`,
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadCv', { status: res.status })));
  }
  return (await res.json()) as CvDocument;
}

/** "Tailor for this application": creates `cvOverride` as a copy of the
 * current `profile.baseCv`. */
export async function createCvOverride(profileId: string, applicationId: string): Promise<CvDocument> {
  const res = await fetch(cvOverrideUrl(profileId, applicationId), { method: 'POST' });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.createOverride', { status: res.status })));
  }
  return (await res.json()) as CvDocument;
}

export async function saveCvOverride(
  profileId: string,
  applicationId: string,
  cv: CvDocument,
): Promise<CvDocument> {
  const res = await fetch(cvOverrideUrl(profileId, applicationId), {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cv),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveCv', { status: res.status })));
  }
  return (await res.json()) as CvDocument;
}

/** "Reset to profile CV": deletes `cvOverride`. */
export async function deleteCvOverride(profileId: string, applicationId: string): Promise<void> {
  const res = await fetch(cvOverrideUrl(profileId, applicationId), { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.resetFailed', { status: res.status })));
  }
}

/** "Copy into master data": copies `cvOverride` into `profile.baseCv`,
 * then removes the override. Returns the updated application (its
 * `cvOverride` is gone afterwards). */
export async function promoteCvOverrideToProfile(profileId: string, applicationId: string): Promise<Application> {
  const res = await fetch(`${cvOverrideUrl(profileId, applicationId)}/promote-to-profile`, { method: 'POST' });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.promoteFailed', { status: res.status })));
  }
  return (await res.json()) as Application;
}

// F1: read-only overview of CV/cover-letter availability plus the profile's
// attachment library, for the "Documents overview" page.
export async function getDocumentSources(
  profileId: string,
  applicationId: string,
): Promise<DocumentSourcesSummary> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/documents/sources`,
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadDocuments', { status: res.status })));
  }
  return (await res.json()) as DocumentSourcesSummary;
}

// F4/F3: PDF export. The download goes through `fetch` (not a plain link)
// so the page can read which documents the server had to leave out of the
// bundle (`X-Cartella-Skipped-Sources`) and say so, instead of handing over
// an incomplete PDF silently.

export function defaultExportUrl(profileId: string, applicationId: string): string {
  return `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/export`;
}

export function bundleExportUrl(profileId: string, applicationId: string, bundleId: string): string {
  return `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/bundles/${encodeURIComponent(bundleId)}/export`;
}

export type ExportSkipReason = 'missing' | 'passwordProtected' | 'unreadable';

export interface SkippedExportSource {
  source: BundleSourceRef;
  reason: ExportSkipReason;
}

function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(header);
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1]);
    } catch {
      // fall through to the plain filename
    }
  }
  const plain = /filename="([^"]*)"/i.exec(header);
  return plain?.[1] ?? null;
}

function parseSkipped(header: string | null): SkippedExportSource[] {
  if (!header) return [];
  try {
    const parsed = JSON.parse(header) as unknown;
    return Array.isArray(parsed) ? (parsed as SkippedExportSource[]) : [];
  } catch {
    return [];
  }
}

/** Downloads an export (`defaultExportUrl`/`bundleExportUrl`) as a file and
 * returns the sources the server could not include. */
export async function downloadExport(url: string): Promise<SkippedExportSource[]> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.export', { status: res.status })));
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileNameFromDisposition(res.headers.get('Content-Disposition')) ?? 'bewerbung.pdf';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
  return parseSkipped(res.headers.get('X-Cartella-Skipped-Sources'));
}

// F2: replaces `application.bundles` wholesale (drag-and-drop bundling on
// the DocumentsWorkspace) -- same "replace the whole document" pattern as
// saveCvOverride. Order within each bundle's `sources` array is the page
// order the later PDF export (F4) will use.
export async function saveBundles(
  profileId: string,
  applicationId: string,
  bundles: DocumentBundle[],
): Promise<DocumentBundle[]> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/bundles`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(bundles),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveBundles', { status: res.status })));
  }
  return (await res.json()) as DocumentBundle[];
}

/** Renders the given (possibly unsaved) cover letter as a PDF with the
 * application's layout, theme and language. */
export async function renderCoverLetterPreview(
  profileId: string,
  applicationId: string,
  coverLetter: CoverLetter,
): Promise<Blob> {
  const res = await fetch(
    `/api/profiles/${encodeURIComponent(profileId)}/applications/${encodeURIComponent(applicationId)}/cover-letter/preview`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(coverLetter),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.pdfPreview', { status: res.status })));
  }
  return res.blob();
}
