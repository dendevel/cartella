import type { CvSection } from '@cartella/shared';
import { z } from 'zod';

// zod mirror of the CvDocument discriminated union in
// packages/shared/src/types.ts. Kept in its own module (rather than inline
// in routes/profiles.ts) because of its size -- the shape must track the
// shared types exactly, field for field.

const requiredString = z.string();
const optionalString = z.string().optional();

const entryDisplayStyleSchema = z.enum(['dots', 'bars', 'tags', 'text', 'bullets']);

const entryItemSchema = z.object({
  id: requiredString,
  labelDe: requiredString,
  labelEn: requiredString,
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]).optional(),
  noteDe: optionalString,
  noteEn: optionalString,
  cefr: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']).optional(),
  native: z.boolean().optional(),
});

const entryGroupSchema = z.object({
  id: requiredString,
  titleDe: requiredString,
  titleEn: requiredString,
  displayStyle: entryDisplayStyleSchema,
  entries: z.array(entryItemSchema),
});

const cvSectionBaseSchema = {
  id: requiredString,
  titleDe: requiredString,
  titleEn: requiredString,
  enabled: z.boolean(),
  column: z.enum(['sidebar', 'main']),
};

const personalDataSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('personalData'),
  showEmail: z.boolean(),
  showPhone: z.boolean(),
  showLinkedin: z.boolean(),
  showXing: z.boolean(),
  showGithub: z.boolean(),
  showLocation: z.boolean(),
  showPhoto: z.boolean().optional(),
});

const skillsSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('skills'),
  groups: z.array(entryGroupSchema),
});

const languagesSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('languages'),
  displayStyle: entryDisplayStyleSchema,
  entries: z.array(entryItemSchema),
});

const datePeriodSchema = z.object({
  from: requiredString,
  to: optionalString,
  current: z.boolean().optional(),
  currentStyle: z.enum(['until', 'since']).optional(),
});

const experiencePositionSchema = z.object({
  id: requiredString,
  dateRange: requiredString,
  period: datePeriodSchema.optional(),
  roleDe: requiredString,
  roleEn: requiredString,
  subtitleDe: optionalString,
  subtitleEn: optionalString,
  bulletsDe: z.array(requiredString),
  bulletsEn: z.array(requiredString),
});

const experienceEntrySchema = z.object({
  id: requiredString,
  employerDateRange: requiredString,
  employerPeriod: datePeriodSchema.optional(),
  employer: requiredString,
  positions: z.array(experiencePositionSchema),
});

const experienceSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('experience'),
  entries: z.array(experienceEntrySchema),
});

const academicDegreeSchema = z.object({
  id: requiredString,
  dateRange: requiredString,
  period: datePeriodSchema.optional(),
  institutionDe: requiredString,
  institutionEn: requiredString,
  degreeDe: requiredString,
  degreeEn: requiredString,
  grade: optionalString,
  fieldDe: optionalString,
  fieldEn: optionalString,
  thesisDe: optionalString,
  thesisEn: optionalString,
});

const academicsSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('academics'),
  degrees: z.array(academicDegreeSchema),
});

const certificateEntrySchema = z.object({
  id: requiredString,
  date: requiredString,
  titleDe: requiredString,
  titleEn: requiredString,
  noteDe: optionalString,
  noteEn: optionalString,
  attachmentId: optionalString,
});

const certificatesSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('certificates'),
  entries: z.array(certificateEntrySchema),
});

const textBlockSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('textBlock'),
  bodyDe: requiredString,
  bodyEn: requiredString,
});

const customListSectionSchema = z.object({
  ...cvSectionBaseSchema,
  type: z.literal('customList'),
  groups: z.array(entryGroupSchema),
});

const cvSectionSchema = z.discriminatedUnion('type', [
  personalDataSectionSchema,
  skillsSectionSchema,
  languagesSectionSchema,
  experienceSectionSchema,
  academicsSectionSchema,
  certificatesSectionSchema,
  textBlockSectionSchema,
  customListSectionSchema,
]);

export const cvDocumentSchema = z.object({
  sections: z.array(cvSectionSchema),
});

// Compile-time exhaustiveness guard: fails to build if CvSection (shared
// types.ts) ever gains/loses a variant that cvSectionSchema doesn't track.
// Without this, a schema missing a whole discriminated-union member still
// type-checks fine, because z.infer<typeof cvSectionSchema> is simply a
// narrower type that's still assignable wherever a CvDocument is expected --
// the mismatch would only surface as silent 400s on valid PUT bodies at
// runtime, not as a compiler error.
type InferredCvSection = z.infer<typeof cvSectionSchema>;
type AssertSchemaCoversCvSection = CvSection extends InferredCvSection ? true : never;
const _assertSchemaCoversCvSection: AssertSchemaCoversCvSection = true;
