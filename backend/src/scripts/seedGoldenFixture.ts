/**
 * One-off, manually-run dev script for Story A3's second acceptance
 * criterion: pre-fill a profile with a complete sample CV (the "golden
 * fixture"). All values below are invented sample data ("Max Mustermann")
 * -- never put real personal data into this file, it is committed to git.
 * Its structure mirrors the section layout of the legacy LaTeX CV
 * (`references/lebenslauf/content/*.tex`: personal data, skills, languages,
 * certificates, intro, experience, academics), so it exercises every
 * renderer the same way the original reference CV did.
 *
 * `specialization`, `interests` and `contact` are deliberately NOT part of
 * the fixture: the legacy `main.tex` has them commented out, and there is no
 * matching `CvSectionType` for them in the current data model anyway.
 *
 * NOT wired into server startup and NOT run by any test -- run manually via
 * `npm run seed -w backend` (uses `tsx`, same as the existing `dev` script).
 * Every run creates a brand-new, independent profile (`createProfile()`
 * always allocates a fresh UUID) -- this script does not check for an
 * existing golden-fixture profile before creating another one. Re-running it
 * is safe in the sense that it can't corrupt anything, but it *will* leave a
 * second, separate profile behind; that's an accepted trade-off for a
 * single-use dev tool, not a bug.
 */
import type { ExperienceSection, CvDocument } from '@cartella/shared';
import { samplePersonalData as personalData, sampleCv as goldenCv } from '../fixtures/sampleCv.js';
import { cvDocumentSchema } from '../schemas/cvDocument.js';
import { createProfile, getProfile, updateBaseCv } from '../services/profileStore.js';

async function main(): Promise<void> {
  // Fail fast on a typo in this file rather than persisting a broken
  // CvDocument -- validate before it ever reaches profileStore.
  const parsed = cvDocumentSchema.parse(goldenCv);

  const profile = await createProfile(personalData);
  const updated = await updateBaseCv(profile.id, parsed as CvDocument);
  if (!updated) {
    throw new Error(`updateBaseCv() unexpectedly returned null for freshly created profile ${profile.id}`);
  }

  // Read the persisted profile back rather than trusting the in-memory
  // `updated` value, so this also catches a broken atomic-write/JSON
  // round-trip, not just a broken in-memory object.
  const reloaded = await getProfile(profile.id);
  if (!reloaded) {
    throw new Error(`getProfile() could not find freshly seeded profile ${profile.id}`);
  }

  const experience = reloaded.baseCv.sections.find(
    (s): s is ExperienceSection => s.type === 'experience',
  );
  const positionCount = experience?.entries.reduce((sum, e) => sum + e.positions.length, 0) ?? 0;

  console.log('Golden fixture profile seeded.');
  console.log(`  Profile ID: ${reloaded.id}`);
  console.log(`  Display name: ${reloaded.displayName}`);
  console.log(`  Sections: ${reloaded.baseCv.sections.length}`);
  console.log(`  Experience positions: ${positionCount}`);
  console.log(
    'Note: this script is not idempotent by design -- running it again creates another, ' +
      'separate profile rather than updating this one.',
  );
}

main().catch((err) => {
  console.error('seedGoldenFixture failed:', err);
  process.exitCode = 1;
});
