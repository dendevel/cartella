import type { BundleSourceRef, DocumentBundle } from '@cartella/shared';
import { z } from 'zod';

// zod mirror of BundleSourceRef/DocumentBundle in packages/shared/src/types.ts
// (F2 -- drag-and-drop bundles). Kept in its own module, same convention as
// cvDocument.ts/coverLetter.ts.

const bundleSourceRefSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('cv') }),
  z.object({ kind: z.literal('coverLetter') }),
  z.object({ kind: z.literal('attachment'), attachmentId: z.string() }),
]);

export const documentBundleSchema = z.object({
  id: z.string(),
  name: z.string(),
  outputFileName: z.string(),
  sources: z.array(bundleSourceRefSchema),
});

// The route replaces `application.bundles` wholesale (same "replace the
// whole document" pattern as `cvDocumentSchema`/`updateBaseCv`), so the body
// is validated as an array of bundles, not a single one.
export const documentBundlesSchema = z.array(documentBundleSchema);

// Compile-time exhaustiveness guards, same rationale as cvDocument.ts: a
// schema missing a discriminated-union member (or a field on DocumentBundle)
// would otherwise still type-check, silently turning valid PUT bodies into
// runtime 400s instead of a compiler error here.
type InferredBundleSourceRef = z.infer<typeof bundleSourceRefSchema>;
type AssertSchemaCoversBundleSourceRef = BundleSourceRef extends InferredBundleSourceRef ? true : never;
const _assertSchemaCoversBundleSourceRef: AssertSchemaCoversBundleSourceRef = true;

type InferredDocumentBundle = z.infer<typeof documentBundleSchema>;
type AssertSchemaCoversDocumentBundle = DocumentBundle extends InferredDocumentBundle ? true : never;
const _assertSchemaCoversDocumentBundle: AssertSchemaCoversDocumentBundle = true;
