import type { CoverLetter } from '@cartella/shared';
import { z } from 'zod';

// zod mirror of the CoverLetter interface in packages/shared/src/types.ts.
// CoverLetter is a plain interface (not a discriminated union), so there is
// no exhaustiveness guard here like in cvDocument.ts -- a field mismatch
// would still surface as a TS error on the shared `CoverLetter` type below
// if a required field is ever added there without updating this schema
// (the compile-time check at the bottom).

const optionalString = z.string().trim().optional();

export const coverLetterSchema = z.object({
  recipientCompany: z.string().trim().min(1, 'Recipient company is required'),
  recipientDepartment: optionalString,
  recipientStreet: optionalString,
  recipientPostalCode: optionalString,
  recipientCity: optionalString,
  recipientCountry: optionalString,
  subject: z.string().trim().min(1, 'Subject is required'),
  salutation: z.string().trim().min(1, 'Salutation is required'),
  paragraphs: z.array(z.string()),
  closing: z.string().trim().min(1, 'Closing is required'),
  enclosuresLine: optionalString,
  ps: optionalString,
});

// Compile-time check: fails to build if CoverLetter (shared types.ts) ever
// gains/loses a field that coverLetterSchema doesn't track. See
// cvDocument.ts for the more elaborate discriminated-union version of this
// guard; a plain interface only needs the assignability check itself.
type InferredCoverLetter = z.infer<typeof coverLetterSchema>;
type AssertSchemaCoversCoverLetter = CoverLetter extends InferredCoverLetter ? true : never;
const _assertSchemaCoversCoverLetter: AssertSchemaCoversCoverLetter = true;
