import type { Attachment } from '@cartella/shared';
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

function attachmentsBaseUrl(profileId: string): string {
  return `/api/profiles/${encodeURIComponent(profileId)}/attachments`;
}

export async function listAttachments(profileId: string): Promise<Attachment[]> {
  const res = await fetch(attachmentsBaseUrl(profileId));
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadAttachments', { status: res.status })));
  }
  return (await res.json()) as Attachment[];
}

export async function uploadAttachment(profileId: string, file: File, label: string): Promise<Attachment> {
  const body = new FormData();
  body.append('file', file);
  if (label.trim()) body.append('label', label.trim());

  const res = await fetch(attachmentsBaseUrl(profileId), { method: 'POST', body });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.uploadFile', { status: res.status })));
  }
  return (await res.json()) as Attachment;
}

export async function deleteAttachment(profileId: string, attachmentId: string): Promise<void> {
  const res = await fetch(`${attachmentsBaseUrl(profileId)}/${encodeURIComponent(attachmentId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.deleteAttachment', { status: res.status })));
  }
}

export function attachmentFileUrl(profileId: string, attachmentId: string): string {
  return `${attachmentsBaseUrl(profileId)}/${encodeURIComponent(attachmentId)}/file`;
}
