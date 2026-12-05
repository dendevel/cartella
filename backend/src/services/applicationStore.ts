import { randomUUID } from 'node:crypto';
import { readdir, readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import type {
  Application,
  CoverLetter,
  CvDocument,
  CvSection,
  DocumentBundle,
  DocumentSourcesSummary,
  Language,
} from '@cartella/shared';
import { writeJsonAtomic } from '../utils/atomicFile.js';
import { isValidUuid } from '../utils/uuid.js';
import { listAttachments } from './attachmentStore.js';
import { updateBaseCv } from './profileStore.js';
import { dataRoot } from '../config.js';
import { DEFAULT_LAYOUT_ID } from '../layouts/registry.js';
import { resolveWithin } from '../utils/safePath.js';

// Applications belong to a profile and are stored nested underneath it:
// backend/data/profiles/<profileId>/applications/<applicationId>.json.
// Reuses profileStore's PROFILES_DATA_DIR override (rather than a separate
// env var) so a test's beforeAll only has to point one env var at a
// throwaway directory to isolate both stores at once. Read lazily for the
// same reason profileStore does: a test's beforeAll may set the env var
// after this module was already imported via the app's static import graph.
function dataDir(): string {
  return process.env.PROFILES_DATA_DIR ?? join(dataRoot(), 'profiles');
}

function applicationFilePath(profileId: string, applicationId: string): string {
  return resolveWithin(dataDir(), profileId, 'applications', `${applicationId}.json`);
}

// Fallback when the caller (POST .../applications) omits layout/theme
// entirely. E1's registry (layoutRegistry.ts) is the source of truth for
// which layouts/themes exist; these two constants just need to name a real,
// currently-registered combination for the no-body-fields-given case.
export { DEFAULT_LAYOUT_ID };
export const DEFAULT_THEME_ID = 'classic-grey';

export interface NewApplicationInput {
  employer: string;
  position: string;
  language: Language;
  /** E1: optional per-application override of the default layout/theme.
   * The route's `createApplicationSchema` has already validated these
   * against the actual layout registry (`layoutRegistry.ts`) before this
   * function ever sees them; when omitted, the existing defaults below
   * apply unchanged (no breaking change for pre-E1 callers/tests). */
  layout?: string;
  theme?: string;
}

/** Creates a new Application under the given profile, using `input.layout`/
 * `input.theme` when given, otherwise the fixed defaults. Callers are
 * responsible for having already verified the profile exists (this store
 * has no notion of "profile not found" -- it just writes the file) and, for
 * `layout`/`theme`, having already validated them against the layout
 * registry. */
export async function createApplication(
  profileId: string,
  input: NewApplicationInput,
): Promise<Application> {
  const now = new Date().toISOString();
  const application: Application = {
    id: randomUUID(),
    profileId,
    employer: input.employer,
    position: input.position,
    language: input.language,
    layout: input.layout ?? DEFAULT_LAYOUT_ID,
    theme: input.theme ?? DEFAULT_THEME_ID,
    bundles: [],
    createdAt: now,
    updatedAt: now,
  };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), application);
  return application;
}

/** Returns `null` (rather than throwing) when either id is malformed or no
 * matching application file exists, so route handlers can turn that into a
 * 404/400 as appropriate. */
export async function getApplication(
  profileId: string,
  applicationId: string,
): Promise<Application | null> {
  if (!isValidUuid(profileId) || !isValidUuid(applicationId)) return null;
  try {
    const raw = await readFile(applicationFilePath(profileId, applicationId), 'utf-8');
    return JSON.parse(raw) as Application;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

/** All applications of a profile, most recently edited first. Unreadable or
 * malformed files are skipped rather than failing the whole listing, same
 * as `profileStore.listProfiles`. Returns `[]` for a malformed profile id or
 * a profile without any applications yet. */
export async function listApplications(profileId: string): Promise<Application[]> {
  if (!isValidUuid(profileId)) return [];
  let fileNames: string[];
  try {
    fileNames = await readdir(resolveWithin(dataDir(), profileId, 'applications'));
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }

  const applications: Application[] = [];
  for (const name of fileNames) {
    const applicationId = name.replace(/\.json$/, '');
    if (applicationId === name || !isValidUuid(applicationId)) continue;
    try {
      const application = await getApplication(profileId, applicationId);
      if (application) applications.push(application);
    } catch {
      // Skip unreadable/corrupt files instead of hiding every other application.
    }
  }
  return applications.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export type ApplicationDetailsInput = Partial<
  Pick<Application, 'employer' | 'position' | 'language' | 'layout' | 'theme' | 'cvReviewedAt' | 'coverLetterSkippedAt'>
>;

/** Merges the given metadata fields into the application and bumps
 * `updatedAt`. Callers must have validated `layout`/`theme` against the
 * layout registry already, same contract as `createApplication`. */
export async function updateApplicationDetails(
  profileId: string,
  applicationId: string,
  input: ApplicationDetailsInput,
): Promise<Application | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const updated: Application = { ...application, ...input, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return updated;
}

/** Deletes the application file. Returns `false` when it did not exist. */
export async function deleteApplication(profileId: string, applicationId: string): Promise<boolean> {
  if (!isValidUuid(profileId) || !isValidUuid(applicationId)) return false;
  try {
    await unlink(applicationFilePath(profileId, applicationId));
    return true;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw err;
  }
}

/** Overwrites `application.coverLetter` and bumps `updatedAt`, atomically.
 * Returns `null` (rather than throwing) when either id is malformed or no
 * matching application exists, so route handlers can turn that into a 404.
 * `coverLetter` stays optional on `Application` -- there is no server-side
 * requirement to ever call this for a given application. */
export async function updateCoverLetter(
  profileId: string,
  applicationId: string,
  coverLetter: CoverLetter,
): Promise<Application | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const updated: Application = {
    ...application,
    coverLetter,
    updatedAt: new Date().toISOString(),
  };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return updated;
}

/** Deletes `application.coverLetter` (if any) and bumps `updatedAt`,
 * atomically. Returns `null` (rather than throwing) when either id is
 * malformed or no matching application exists. */
export async function removeCoverLetter(
  profileId: string,
  applicationId: string,
): Promise<Application | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const { coverLetter: _removed, ...rest } = application;
  const updated: Application = { ...rest, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return updated;
}

// ---------- C3: per-application CV override ----------
//
// `cvOverride` is an independent deep copy of a CvDocument (see
// packages/shared/src/types.ts) -- it must never mutate `profile.baseCv`
// except via the explicit promote-to-profile action below. Callers (routes)
// are expected to have already fetched the owning `Profile` for its own
// 404-vs-not-found check, the same way the existing routes above do; the
// current `profile.baseCv` is therefore passed in by the caller rather than
// re-fetched here, except in `promoteCvOverrideToProfile`, which genuinely
// needs to *write* the profile and so imports `updateBaseCv` directly.

/** Returns the CV that should actually be rendered/edited for this
 * application: its own override if one exists, otherwise the given
 * `baseCv` (the caller's already-fetched `profile.baseCv`). Returns `null`
 * when the application does not exist. */
export async function getEffectiveCv(
  profileId: string,
  applicationId: string,
  baseCv: CvDocument,
): Promise<CvDocument | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;
  return application.cvOverride ?? baseCv;
}

/** Creates `application.cvOverride` as a deep copy of the given `baseCv`
 * (the caller's already-fetched *current* `profile.baseCv` -- "Tailor for
 * this application" always starts from the profile CV, never from an
 * already-existing override). Returns `null` when the application does not
 * exist.
 *
 * Design decision: calling this again when an override already exists
 * *overwrites* it with a fresh copy of the current profile CV, rather than
 * failing with 409. The frontend only ever surfaces the "Tailor for this
 * application" action while no override exists (it switches to the full editor
 * once one does), so in practice this path only re-triggers via a direct API
 * call; treating it as an explicit "reset to profile CV" is simpler than
 * introducing a second, differently-named endpoint for the same effect and
 * matches "Reset to profile CV" in spirit (start over from the
 * profile). */
export async function createCvOverride(
  profileId: string,
  applicationId: string,
  baseCv: CvDocument,
): Promise<Application | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const cvOverride: CvDocument = structuredClone(baseCv);
  const updated: Application = { ...application, cvOverride, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return updated;
}

export type UpdateCvOverrideResult =
  | { status: 'not-found' }
  | { status: 'no-override' }
  | { status: 'ok'; application: Application };

/** Overwrites an *existing* `application.cvOverride`. Design decision:
 * strictly requires an override to already exist ("no-override" outcome
 * rather than an implicit upsert) -- editing presupposes "Tailor for
 * this application" was already clicked, and silently creating one here
 * would blur that explicit two-step flow (create-from-profile, then edit)
 * that the acceptance criteria describe. */
export async function updateCvOverride(
  profileId: string,
  applicationId: string,
  cvOverride: CvDocument,
): Promise<UpdateCvOverrideResult> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return { status: 'not-found' };
  if (!application.cvOverride) return { status: 'no-override' };

  const updated: Application = { ...application, cvOverride, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return { status: 'ok', application: updated };
}

/** Deletes `application.cvOverride` (if any) and bumps `updatedAt`,
 * atomically -- idempotent, same shape as `removeCoverLetter`. Returns
 * `null` when the application does not exist. */
export async function removeCvOverride(
  profileId: string,
  applicationId: string,
): Promise<Application | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const { cvOverride: _removed, ...rest } = application;
  const updated: Application = { ...rest, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return updated;
}

export type PromoteCvOverrideResult =
  | { status: 'application-not-found' }
  | { status: 'no-override' }
  | { status: 'profile-not-found' }
  | { status: 'ok'; application: Application };

/** Copies `application.cvOverride` into `profile.baseCv` (via
 * `profileStore.updateBaseCv`), then removes the override from the
 * application -- "Copy into master data". The only function in this
 * module that writes to the profile store, which is why it is the only one
 * that imports from `profileStore.ts` (no circular dependency: `profileStore
 * .ts` imports nothing from here). */
export async function promoteCvOverrideToProfile(
  profileId: string,
  applicationId: string,
): Promise<PromoteCvOverrideResult> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return { status: 'application-not-found' };
  if (!application.cvOverride) return { status: 'no-override' };

  const updatedProfile = await updateBaseCv(profileId, application.cvOverride);
  if (!updatedProfile) return { status: 'profile-not-found' };

  const { cvOverride: _promoted, ...rest } = application;
  const updatedApplication: Application = { ...rest, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updatedApplication);
  return { status: 'ok', application: updatedApplication };
}

// ---------- F1: document sources overview ----------

/** Whether a section actually has something to show, not just whether it's
 * switched on -- an `enabled: true` section with no entries/text is not
 * "available" for a document-sources overview. Exhaustive over
 * `CvSectionType`; a `never` fallthrough makes this fail to compile (not
 * silently return `false`) if a new section type is ever added. */
function sectionHasContent(section: CvSection): boolean {
  switch (section.type) {
    case 'personalData':
      // Reflects the profile's own personal data, which always has at
      // least a name -- enabled is all that's meaningful here.
      return true;
    case 'skills':
    case 'customList':
      return section.groups.some((group) => group.entries.length > 0);
    case 'languages':
      return section.entries.length > 0;
    case 'experience':
      return section.entries.length > 0;
    case 'academics':
      return section.degrees.length > 0;
    case 'certificates':
      return section.entries.length > 0;
    case 'textBlock':
      return section.bodyDe.trim() !== '' || section.bodyEn.trim() !== '';
    default: {
      const _exhaustive: never = section;
      return _exhaustive;
    }
  }
}

/** Gathers the three data sources shown on the F1 "Documents overview":
 * CV availability, cover-letter availability, and the *profile's* full
 * attachment library (not application-specific -- attachments belong to the
 * profile, see `Attachment.profileId`, and D2 will later let individual
 * `certificates` entries link to one via `attachmentId`). Mirrors
 * `getEffectiveCv`'s calling convention: the caller has already fetched the
 * owning `Profile` for its own 404-vs-not-found check and passes in
 * `profile.baseCv` rather than this function re-fetching the profile.
 * Returns `null` when the application does not exist. */
export async function getDocumentSources(
  profileId: string,
  applicationId: string,
  baseCv: CvDocument,
): Promise<DocumentSourcesSummary | null> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return null;

  const effectiveCv = application.cvOverride ?? baseCv;
  const attachments = await listAttachments(profileId);

  return {
    cv: { available: effectiveCv.sections.some((section) => section.enabled && sectionHasContent(section)) },
    coverLetter: { available: application.coverLetter != null },
    attachments,
  };
}

// ---------- F2: drag-and-drop bundles ----------

export type UpdateBundlesResult =
  | { status: 'not-found' }
  | { status: 'invalid-attachment-ref' }
  | { status: 'ok'; application: Application };

/** Overwrites `application.bundles` wholesale (same "replace the whole
 * document" pattern as `updateCvOverride`), atomically. Validates that every
 * `{kind:'attachment', attachmentId}` source actually refers to an
 * attachment belonging to this profile *at write time* -- cheap to check
 * here (attachments are already listed for `getDocumentSources`) and
 * prevents a bundle from being saved with a reference that's already dead or
 * foreign. This is not a standing invariant: there is no cascade-delete from
 * `attachmentStore.deleteAttachment`, so a bundle saved while its attachment
 * still existed can end up with a now-dangling `attachmentId` if that
 * attachment is deleted afterwards. Saving that same bundle unchanged would
 * then be rejected here until the dead source is removed -- a future export
 * step (F4) needs to handle a bundle whose sources don't all resolve, since
 * this function only guards the moment of saving, not ongoing consistency.
 * Reordering a bundle's `sources` array *is* the "change page order"
 * operation (F2's second acceptance criterion) -- there is no separate
 * index/order field. */
export async function updateBundles(
  profileId: string,
  applicationId: string,
  bundles: DocumentBundle[],
): Promise<UpdateBundlesResult> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return { status: 'not-found' };

  const attachments = await listAttachments(profileId);
  const validAttachmentIds = new Set(attachments.map((a) => a.id));
  const hasInvalidAttachmentRef = bundles.some((bundle) =>
    bundle.sources.some((source) => source.kind === 'attachment' && !validAttachmentIds.has(source.attachmentId)),
  );
  if (hasInvalidAttachmentRef) return { status: 'invalid-attachment-ref' };

  const updated: Application = { ...application, bundles, updatedAt: new Date().toISOString() };
  await writeJsonAtomic(applicationFilePath(profileId, application.id), updated);
  return { status: 'ok', application: updated };
}

/** Records a successful PDF export (step "Documents & export" of the
 * application flow). Deliberately leaves `updatedAt` alone: exporting is
 * not an edit. */
export async function markExported(profileId: string, applicationId: string): Promise<void> {
  const application = await getApplication(profileId, applicationId);
  if (!application) return;
  await writeJsonAtomic(applicationFilePath(profileId, application.id), {
    ...application,
    exportedAt: new Date().toISOString(),
  });
}
