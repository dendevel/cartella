import { stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { writeFileAtomic } from '../utils/atomicFile.js';
import { isValidUuid } from '../utils/uuid.js';
import { dataRoot } from '../config.js';
import { resolveWithin } from '../utils/safePath.js';

// One profile photo per profile, stored next to its other per-profile data:
// backend/data/profiles/<profileId>/photo.jpg (or .png). The file name is
// fixed server-side and never derived from client input -- in particular
// NOT from `PersonalData.photoPath`, which is an unvalidated client string
// (see renderCv.ts for why reading that would be a local-file-read hole).
// Reuses profileStore's PROFILES_DATA_DIR override, read lazily for the same
// reason the other stores do.
function dataDir(): string {
  return process.env.PROFILES_DATA_DIR ?? join(dataRoot(), 'profiles');
}

/** 5 MB -- plenty for a CV portrait. Enforced by multer at the route layer
 * while the upload streams in, and again here as defense in depth. */
export const MAX_PHOTO_SIZE_BYTES = 5 * 1024 * 1024;

export type PhotoFormat = 'jpg' | 'png';

const MIME_TYPES: Record<PhotoFormat, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
};

const FORMATS: PhotoFormat[] = ['jpg', 'png'];

function photoPath(profileId: string, format: PhotoFormat): string {
  return resolveWithin(dataDir(), profileId, `photo.${format}`);
}

/** Detects JPEG/PNG from the file's magic bytes -- the only formats
 * pdflatex's `\includegraphics` embeds natively. Returns `null` for anything
 * else, regardless of what the client claimed the file was. */
export function detectPhotoFormat(buffer: Buffer): PhotoFormat | null {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'jpg';
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buffer.length >= pngSignature.length && pngSignature.every((byte, i) => buffer[i] === byte)) return 'png';
  return null;
}

export interface StoredPhoto {
  format: PhotoFormat;
  mimeType: string;
  /** Absolute path of the stored file, for copying into a render workdir. */
  filePath: string;
}

/** Returns the profile's photo, if one was uploaded. */
export async function getPhoto(profileId: string): Promise<StoredPhoto | null> {
  if (!isValidUuid(profileId)) return null;
  for (const format of FORMATS) {
    const filePath = photoPath(profileId, format);
    try {
      await stat(filePath);
      return { format, mimeType: MIME_TYPES[format], filePath };
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
  return null;
}

/** Stores `buffer` as the profile's photo, replacing any previous one (also
 * one in the other format). Callers must have checked the profile exists;
 * the format check happens here so nothing but a real JPEG/PNG is ever
 * written. Returns `null` for an unsupported/invalid image. */
export async function savePhoto(profileId: string, buffer: Buffer): Promise<StoredPhoto | null> {
  if (!isValidUuid(profileId) || buffer.length > MAX_PHOTO_SIZE_BYTES) return null;
  const format = detectPhotoFormat(buffer);
  if (!format) return null;

  const filePath = photoPath(profileId, format);
  await writeFileAtomic(filePath, buffer);
  for (const other of FORMATS) {
    if (other !== format) await unlink(photoPath(profileId, other)).catch(() => undefined);
  }
  return { format, mimeType: MIME_TYPES[format], filePath };
}

/** Removes the profile's photo. Returns `false` if there was none. */
export async function deletePhoto(profileId: string): Promise<boolean> {
  if (!isValidUuid(profileId)) return false;
  let removed = false;
  for (const format of FORMATS) {
    try {
      await unlink(photoPath(profileId, format));
      removed = true;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
  }
  return removed;
}
