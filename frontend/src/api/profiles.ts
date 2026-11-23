import type { CvDocument, Language, PersonalData, Profile, ThemeColors } from '@cartella/shared';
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

export async function createProfile(personalData: PersonalData): Promise<Profile> {
  const res = await fetch('/api/profiles', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ personalData }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.createProfile', { status: res.status })));
  }
  return (await res.json()) as Profile;
}

export async function listProfiles(): Promise<Profile[]> {
  const res = await fetch('/api/profiles');
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadProfiles', { status: res.status })));
  }
  return (await res.json()) as Profile[];
}

export async function getProfile(id: string): Promise<Profile> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(id)}`);
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadProfile', { status: res.status })));
  }
  return (await res.json()) as Profile;
}

export async function updateCv(id: string, cv: CvDocument): Promise<CvDocument> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(id)}/cv`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cv),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveCv', { status: res.status })));
  }
  return (await res.json()) as CvDocument;
}

export async function updatePersonalData(id: string, personalData: PersonalData): Promise<Profile> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(id)}/personal-data`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(personalData),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.savePersonalData', { status: res.status })));
  }
  return (await res.json()) as Profile;
}

export interface CvPreviewOptions {
  language: Language;
  layout?: string;
  theme?: string;
  /** Unsaved theme colours to render instead of the stored ones. */
  themeColors?: ThemeColors;
}

/** Renders the given -- possibly unsaved -- CV to a PDF via the real LaTeX
 * pipeline, without persisting anything. */
export async function renderCvPreview(id: string, cv: CvDocument, options: CvPreviewOptions): Promise<Blob> {
  const res = await fetch(`/api/profiles/${encodeURIComponent(id)}/cv/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ cv, ...options }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.pdfPreview', { status: res.status })));
  }
  return res.blob();
}
