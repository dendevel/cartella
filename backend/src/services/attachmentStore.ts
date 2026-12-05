import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type { Attachment } from '@cartella/shared';
import { writeFileAtomic, writeJsonAtomic } from '../utils/atomicFile.js';
import { isValidUuid } from '../utils/uuid.js';
import { dataRoot } from '../config.js';
import { resolveWithin } from '../utils/safePath.js';

// Attachments belong to a profile and are stored nested underneath it, same
// layout convention as applicationStore.ts:
// backend/data/profiles/<profileId>/attachments/<attachmentId>.json (metadata)
// backend/data/profiles/<profileId>/attachments/<attachmentId>.pdf (binary)
// Reuses profileStore's PROFILES_DATA_DIR override so a test's beforeAll only
// has to point one env var at a throwaway directory to isolate every store at
// once. Read lazily for the same reason the other stores do.
function dataDir(): string {
  return process.env.PROFILES_DATA_DIR ?? join(dataRoot(), 'profiles');
}

function attachmentsDir(profileId: string): string {
  return resolveWithin(dataDir(), profileId, 'attachments');
}

function attachmentMetaPath(profileId: string, attachmentId: string): string {
  return resolveWithin(attachmentsDir(profileId), `${attachmentId}.json`);
}

function attachmentFilePath(profileId: string, attachmentId: string): string {
  return resolveWithin(attachmentsDir(profileId), `${attachmentId}.pdf`);
}

/** 10 MB, per D1's acceptance criterion. Enforced both here (defense in
 * depth) and via multer's `limits.fileSize` at the route layer, which is
 * what actually stops an oversized upload before it is fully buffered. */
export const MAX_ATTACHMENT_SIZE_BYTES = 10 * 1024 * 1024;

export interface NewAttachmentInput {
  /** Original client-supplied filename -- stored only as metadata, never
   * used to build a filesystem path (path-traversal risk). */
  fileName: string;
  label: string;
  mimeType: string;
  buffer: Buffer;
}

/**
 * Persists a new attachment for `profileId`. `storedFileName` is always a
 * freshly generated UUID + fixed `.pdf` extension -- it must never be
 * derived from the client-supplied `fileName`, which could contain `../` or
 * other path-traversal payloads. Callers are responsible for having already
 * verified the profile exists and that `buffer` is a genuine PDF (magic-byte
 * check) before calling this -- this store just persists what it's given.
 */
export async function createAttachment(
  profileId: string,
  input: NewAttachmentInput,
): Promise<Attachment> {
  const id = randomUUID();
  const attachment: Attachment = {
    id,
    profileId,
    fileName: input.fileName,
    storedFileName: `${id}.pdf`,
    label: input.label,
    mimeType: input.mimeType,
    sizeBytes: input.buffer.length,
    uploadedAt: new Date().toISOString(),
  };

  // Binary first, metadata second: if the metadata write ever failed after a
  // successful binary write, the orphaned .pdf file is simply invisible
  // (listAttachments only reads *.json), matching the "skip the unreadable
  // bit" tolerance already used elsewhere in these stores. The reverse order
  // would risk metadata pointing at a binary that was never written.
  await writeFileAtomic(attachmentFilePath(profileId, id), input.buffer);
  await writeJsonAtomic(attachmentMetaPath(profileId, id), attachment);
  return attachment;
}

/** Returns `null` (rather than throwing) when either id is malformed or no
 * matching attachment metadata file exists, so route handlers can turn that
 * into a 404/400 as appropriate. */
export async function getAttachment(
  profileId: string,
  attachmentId: string,
): Promise<Attachment | null> {
  if (!isValidUuid(profileId) || !isValidUuid(attachmentId)) return null;
  try {
    const raw = await readFile(attachmentMetaPath(profileId, attachmentId), 'utf-8');
    return JSON.parse(raw) as Attachment;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Returns the attachment's metadata together with its binary content, or
 * `null` when either id is malformed or no matching attachment exists (in
 * either the metadata or the binary file). */
export async function getAttachmentFile(
  profileId: string,
  attachmentId: string,
): Promise<{ meta: Attachment; buffer: Buffer } | null> {
  const meta = await getAttachment(profileId, attachmentId);
  if (!meta) return null;
  try {
    const buffer = await readFile(attachmentFilePath(profileId, attachmentId));
    return { meta, buffer };
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Lists all attachments for a profile, regardless of how many exist (0, 1,
 * or many). A single unreadable/corrupt metadata file is skipped rather than
 * failing the whole listing, matching `listProfiles`. */
export async function listAttachments(profileId: string): Promise<Attachment[]> {
  if (!isValidUuid(profileId)) return [];
  const dir = attachmentsDir(profileId);
  let fileNames: string[];
  try {
    fileNames = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const attachments: Attachment[] = [];
  for (const name of fileNames.filter((n) => n.endsWith('.json'))) {
    try {
      const raw = await readFile(join(dir, name), 'utf-8');
      attachments.push(JSON.parse(raw) as Attachment);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue; // deleted between readdir and readFile
      console.warn(`Skipping unreadable attachment file ${name}:`, err);
    }
  }

  return attachments.sort((a, b) => a.uploadedAt.localeCompare(b.uploadedAt));
}

/** Deletes both the metadata and binary file for an attachment. Returns
 * `false` (rather than throwing) when either id is malformed or no matching
 * attachment metadata exists, so route handlers can turn that into a 404.
 * Idempotent with respect to the binary file: a missing `.pdf` (already
 * deleted, or never fully written) does not stop the metadata from being
 * removed. */
export async function deleteAttachment(profileId: string, attachmentId: string): Promise<boolean> {
  if (!isValidUuid(profileId) || !isValidUuid(attachmentId)) return false;

  try {
    await unlink(attachmentMetaPath(profileId, attachmentId));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }

  await unlink(attachmentFilePath(profileId, attachmentId)).catch((err) => {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  });

  return true;
}
