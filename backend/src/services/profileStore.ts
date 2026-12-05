import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CvDocument, PersonalData, Profile } from '@cartella/shared';
import { writeJsonAtomic } from '../utils/atomicFile.js';
import { isValidUuid } from '../utils/uuid.js';
import { dataRoot } from '../config.js';
import { resolveWithin } from '../utils/safePath.js';

// <dataRoot>/profiles (see config.ts: backend/data in dev, the app's
// Application Support folder in the desktop build). Overridable via
// env var so tests can point at a throwaway directory instead of polluting
// the real dev data. Read lazily (not cached at import time) so a test's
// beforeAll can set the env var after this module has already been
// imported via the app's static import graph.
function dataDir(): string {
  return process.env.PROFILES_DATA_DIR ?? join(dataRoot(), 'profiles');
}

function profileFilePath(id: string): string {
  return resolveWithin(dataDir(), `${id}.json`);
}

function emptyCv(): Profile['baseCv'] {
  return { sections: [] };
}

export async function createProfile(personalData: PersonalData): Promise<Profile> {
  const now = new Date().toISOString();
  const displayName = `${personalData.firstName} ${personalData.lastName}`.trim();
  const profile: Profile = {
    id: randomUUID(),
    displayName,
    personalData,
    baseCv: emptyCv(),
    createdAt: now,
    updatedAt: now,
  };
  await writeJsonAtomic(profileFilePath(profile.id), profile);
  return profile;
}

export async function getProfile(id: string): Promise<Profile | null> {
  if (!isValidUuid(id)) return null;
  try {
    const raw = await readFile(profileFilePath(id), 'utf-8');
    return JSON.parse(raw) as Profile;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** Overwrites `profile.baseCv` and bumps `updatedAt`, atomically. Returns
 * `null` (rather than throwing) when the profile does not exist, so route
 * handlers can turn that into a 404.
 *
 * Read-modify-write with no locking/versioning: two concurrent calls for the
 * same id silently last-write-wins. Accepted for this single-user local
 * tool; revisit if concurrent editing ever becomes a real scenario. */
export async function updateBaseCv(id: string, baseCv: CvDocument): Promise<Profile | null> {
  const profile = await getProfile(id);
  if (!profile) return null;

  const updated: Profile = {
    ...profile,
    baseCv,
    updatedAt: new Date().toISOString(),
  };
  await writeJsonAtomic(profileFilePath(id), updated);
  return updated;
}

/** Overwrites `profile.personalData` (keeping `displayName` in sync with the
 * name) and bumps `updatedAt`. Same null-for-missing and last-write-wins
 * contract as `updateBaseCv`. */
export async function updatePersonalData(id: string, personalData: PersonalData): Promise<Profile | null> {
  const profile = await getProfile(id);
  if (!profile) return null;

  const updated: Profile = {
    ...profile,
    displayName: `${personalData.firstName} ${personalData.lastName}`.trim(),
    personalData,
    updatedAt: new Date().toISOString(),
  };
  await writeJsonAtomic(profileFilePath(id), updated);
  return updated;
}

/** Lists all profiles, regardless of how many exist (0, 1, or many). No
 * caller may assume a fixed number of profiles or a particular ID. A single
 * unreadable/corrupt profile file is skipped rather than failing the whole
 * listing. */
export async function listProfiles(): Promise<Profile[]> {
  const dir = dataDir();
  let fileNames: string[];
  try {
    fileNames = await readdir(dir);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const profiles: Profile[] = [];
  for (const name of fileNames.filter((n) => n.endsWith('.json'))) {
    try {
      const raw = await readFile(join(dir, name), 'utf-8');
      profiles.push(JSON.parse(raw) as Profile);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') continue; // deleted between readdir and readFile
      console.warn(`Skipping unreadable profile file ${name}:`, err);
    }
  }

  return profiles.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}
