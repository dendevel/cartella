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

function photoEndpoint(profileId: string): string {
  return `/api/profiles/${encodeURIComponent(profileId)}/photo`;
}

/** `<img>` URL of the profile photo. The server replaces photos in place
 * under one URL, so callers pass a `version` that changes after every
 * upload to make the browser actually fetch the new image. */
export function photoUrl(profileId: string, version: number): string {
  return `${photoEndpoint(profileId)}?v=${version}`;
}

export async function hasPhoto(profileId: string): Promise<boolean> {
  const res = await fetch(photoEndpoint(profileId), { method: 'HEAD' });
  if (res.status === 404) return false;
  if (!res.ok) throw new Error(t('api.checkPhoto', { status: res.status }));
  return true;
}

export async function uploadPhoto(profileId: string, file: File): Promise<void> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch(photoEndpoint(profileId), { method: 'PUT', body });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.uploadPhoto', { status: res.status })));
  }
}

export async function deletePhoto(profileId: string): Promise<void> {
  const res = await fetch(photoEndpoint(profileId), { method: 'DELETE' });
  if (!res.ok && res.status !== 404) {
    throw new Error(await parseErrorMessage(res, t('api.removePhoto', { status: res.status })));
  }
}
