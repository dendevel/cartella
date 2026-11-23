import { randomUUID } from 'node:crypto';
import { mkdir, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/**
 * Writes `data` to `filePath` atomically: write to a temp file in the same
 * directory, then rename over the target. Keeps the data directory
 * human-inspectable and never leaves a half-written file behind. Shared by
 * `writeJsonAtomic` (metadata) and callers that need to persist raw binary
 * content (e.g. uploaded attachment files) with the same guarantee.
 */
export async function writeFileAtomic(filePath: string, data: string | Buffer): Promise<void> {
  const dir = dirname(filePath);
  await mkdir(dir, { recursive: true });
  const tmpPath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(tmpPath, data);
  try {
    await rename(tmpPath, filePath);
  } catch (err) {
    await unlink(tmpPath).catch(() => {});
    throw err;
  }
}

/**
 * Writes JSON to `filePath` atomically: serialize to a temp file in the same
 * directory, then rename over the target. Keeps the data directory
 * human-inspectable and never leaves a half-written file behind.
 */
export async function writeJsonAtomic(filePath: string, data: unknown): Promise<void> {
  await writeFileAtomic(filePath, JSON.stringify(data, null, 2));
}
