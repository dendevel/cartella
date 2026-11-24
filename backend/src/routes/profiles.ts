import type { Response } from 'express';
import { Router } from 'express';
import { z } from 'zod';
import type { Application, BundleSourceRef, CvDocument, Profile } from '@cartella/shared';
import { validateUuidParam } from '../middleware/validateUuidParam.js';
import { coverLetterSchema } from '../schemas/coverLetter.js';
import { cvDocumentSchema } from '../schemas/cvDocument.js';
import { themeColorsSchema } from '../schemas/themeColors.js';
import { documentBundlesSchema } from '../schemas/documentBundle.js';
import {
  createApplication,
  createCvOverride,
  DEFAULT_LAYOUT_ID,
  DEFAULT_THEME_ID,
  deleteApplication,
  getApplication,
  getDocumentSources,
  getEffectiveCv,
  listApplications,
  promoteCvOverrideToProfile,
  removeCoverLetter,
  removeCvOverride,
  markExported,
  updateApplicationDetails,
  updateBundles,
  updateCoverLetter,
  updateCvOverride,
} from '../services/applicationStore.js';
import type { ApplicationDetailsInput } from '../services/applicationStore.js';
import { colorSlotMismatch, getLayout, getThemeDefinition, isValidThemeForLayout } from '../services/layoutRegistry.js';
import { renderCoverLetterToPdf, renderCvToPdf } from '../layouts/render.js';
import {
  defaultExportFileName,
  EmptyExportError,
  ensurePdfFileName,
  renderBundleToPdf,
} from '../services/documentExport.js';
import { createProfile, getProfile, listProfiles, updateBaseCv, updatePersonalData } from '../services/profileStore.js';
import { contentDispositionHeader } from '../utils/contentDisposition.js';

const optionalString = z.string().trim().optional();

const personalDataSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  addressLine1: optionalString,
  postalCode: optionalString,
  city: optionalString,
  country: optionalString,
  email: optionalString,
  phone: optionalString,
  linkedin: optionalString,
  xing: optionalString,
  github: optionalString,
  photoPath: optionalString,
});

const createProfileSchema = z.object({
  personalData: personalDataSchema,
});

// E1: `layout`/`theme` are optional -- omitting them keeps the pre-E1
// behaviour of falling back to `applicationStore`'s fixed defaults (no
// breaking change for existing callers/tests). When given, both are
// validated against the actual layout registry (`layoutRegistry.ts`,
// backed by `GET /api/layouts`) rather than a second, hand-maintained
// allowlist -- `theme` in particular must never reach
// `applicationStore.createApplication` unvalidated, since it eventually
// picks which `ThemeColors` get resolved for this application's renders
// (E2; see `documentExport.ts`).
//
// E2: the registry now also considers persisted custom themes
// (`themeStore.ts`), which requires a filesystem read -- `getLayout` is
// therefore `async` now, which is why this schema's `superRefine`/
// `transform` below are async and why the route
// parses it with `safeParseAsync` instead of `safeParse`.
const createApplicationSchema = z
  .object({
    employer: z.string().trim().min(1, 'Employer is required'),
    position: z.string().trim().min(1, 'Position is required'),
    language: z.enum(['de', 'en']),
    layout: z.string().trim().min(1).optional(),
    theme: z.string().trim().min(1).optional(),
  })
  .superRefine(async (data, ctx) => {
    const layoutId = data.layout ?? DEFAULT_LAYOUT_ID;
    const layout = await getLayout(layoutId);
    if (!layout) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['layout'],
        message: `Unknown layout "${layoutId}"`,
      });
      return;
    }
    if (data.theme !== undefined && !(await isValidThemeForLayout(layoutId, data.theme))) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['theme'],
        message: `Unknown theme "${data.theme}" for layout "${layoutId}"`,
      });
    }
  })
  // If the caller picked a specific layout but left `theme` unset, default to
  // that LAYOUT's own first theme rather than the global DEFAULT_THEME_ID --
  // once a second layout is registered (E1's whole "zukunftsfest" point),
  // DEFAULT_THEME_ID might not even be one of its themes. Only applies when
  // `layout` was actually given; omitting both keeps today's exact defaults
  // (applicationStore.createApplication's own `?? DEFAULT_THEME_ID`/
  // `?? DEFAULT_LAYOUT_ID` fallback), so pre-E1 callers are unaffected.
  .transform(async (data) => {
    if (data.layout !== undefined && data.theme === undefined) {
      const layout = await getLayout(data.layout);
      const firstTheme = layout?.themes[0]?.id;
      if (firstTheme) return { ...data, theme: firstTheme };
    }
    return data;
  });

export const profilesRouter = Router();

profilesRouter.post('/', async (req, res, next) => {
  const parsed = createProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid profile data', details: parsed.error.flatten() });
    return;
  }

  try {
    const profile = await createProfile(parsed.data.personalData);
    res.status(201).json(profile);
  } catch (err) {
    next(err);
  }
});

profilesRouter.get('/', async (_req, res, next) => {
  try {
    const profiles = await listProfiles();
    res.json(profiles);
  } catch (err) {
    next(err);
  }
});

profilesRouter.get('/:id', validateUuidParam('id'), async (req, res, next) => {
  try {
    const profile = await getProfile(req.params.id as string);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json(profile);
  } catch (err) {
    next(err);
  }
});

profilesRouter.get('/:id/cv', validateUuidParam('id'), async (req, res, next) => {
  try {
    const profile = await getProfile(req.params.id as string);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json(profile.baseCv);
  } catch (err) {
    next(err);
  }
});

profilesRouter.put('/:id/cv', validateUuidParam('id'), async (req, res, next) => {
  const parsed = cvDocumentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CV document', details: parsed.error.flatten() });
    return;
  }

  try {
    const updated = await updateBaseCv(req.params.id as string, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json(updated.baseCv);
  } catch (err) {
    next(err);
  }
});

const cvPreviewSchema = z.object({
  cv: cvDocumentSchema,
  language: z.enum(['de', 'en']),
  layout: z.string().trim().min(1).optional(),
  theme: z.string().trim().min(1).optional(),
  /** Unsaved colours to render instead of the theme's stored ones (live
   * preview while editing a theme on "CV designs"). */
  themeColors: themeColorsSchema.optional(),
});

// Live PDF preview for the CV editors: renders the *posted* (possibly not
// yet saved) CV with the real LaTeX pipeline, so the visual editor's HTML
// approximation can always be checked against the actual output. Nothing is
// persisted. Layout/theme default to the application defaults.
profilesRouter.post('/:id/cv/preview', validateUuidParam('id'), async (req, res, next) => {
  const parsed = cvPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preview request', details: parsed.error.flatten() });
    return;
  }

  try {
    const profile = await getProfile(req.params.id as string);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const layoutId = parsed.data.layout ?? DEFAULT_LAYOUT_ID;
    const layout = await getLayout(layoutId);
    const themeId = parsed.data.theme ?? (layoutId === DEFAULT_LAYOUT_ID ? DEFAULT_THEME_ID : layout?.themes[0]?.id);
    const theme = themeId ? await getThemeDefinition(layoutId, themeId) : null;
    if (!layout || !theme) {
      res.status(400).json({ error: 'Unknown layout or theme' });
      return;
    }
    const mismatch = parsed.data.themeColors ? colorSlotMismatch(layout, parsed.data.themeColors) : null;
    if (mismatch) {
      res.status(400).json({ error: 'Invalid preview request', details: { formErrors: [mismatch] } });
      return;
    }

    try {
      const pdf = await renderCvToPdf(
        profile,
        parsed.data.cv,
        parsed.data.language,
        layout.id,
        parsed.data.themeColors ?? theme.colors,
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', contentDispositionHeader('Lebenslauf-Vorschau.pdf', 'inline'));
      res.send(pdf);
    } catch (err) {
      console.error('CV preview failed:', err);
      res.status(500).json({ error: 'Could not generate the preview' });
    }
  } catch (err) {
    next(err);
  }
});

profilesRouter.put('/:id/personal-data', validateUuidParam('id'), async (req, res, next) => {
  const parsed = personalDataSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid personal data', details: parsed.error.flatten() });
    return;
  }

  try {
    const updated = await updatePersonalData(req.params.id as string, parsed.data);
    if (!updated) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

profilesRouter.post('/:id/applications', validateUuidParam('id'), async (req, res, next) => {
  const parsed = await createApplicationSchema.safeParseAsync(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid application data', details: parsed.error.flatten() });
    return;
  }

  try {
    const profile = await getProfile(req.params.id as string);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const application = await createApplication(profile.id, parsed.data);
    res.status(201).json(application);
  } catch (err) {
    next(err);
  }
});

// GET-by-id is included alongside C1's create endpoint (rather than deferred
// to C2/C3) because those stories need a way to load an already-created
// application; it stays a plain read with no C2/C3 behaviour.
profilesRouter.get(
  '/:id/applications/:applicationId',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const application = await getApplication(profile.id, req.params.applicationId as string);
      if (!application) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.json(application);
    } catch (err) {
      next(err);
    }
  },
);

// Application history: every application of the profile, most recently
// edited first, so saved drafts can be reopened and continued later.
profilesRouter.get('/:id/applications', validateUuidParam('id'), async (req, res, next) => {
  try {
    const profile = await getProfile(req.params.id as string);
    if (!profile) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    res.json(await listApplications(profile.id));
  } catch (err) {
    next(err);
  }
});

const updateApplicationSchema = z
  .object({
    employer: z.string().trim().min(1, 'Employer is required').optional(),
    position: z.string().trim().min(1, 'Position is required').optional(),
    language: z.enum(['de', 'en']).optional(),
    layout: z.string().trim().min(1).optional(),
    theme: z.string().trim().min(1).optional(),
    /** true marks the application's CV step as done, false undoes it. */
    cvReviewed: z.boolean().optional(),
    /** true skips the optional cover letter step, false undoes it. */
    coverLetterSkipped: z.boolean().optional(),
  })
  .strict();

// Edits an existing application's metadata after the fact. Same registry
// validation as `createApplicationSchema`, but against the *effective*
// layout (the new one if given, else the stored one): switching layout
// without naming a theme falls back to that layout's first theme when the
// current theme doesn't belong to it.
profilesRouter.patch(
  '/:id/applications/:applicationId',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    const parsed = updateApplicationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid application data', details: parsed.error.flatten() });
      return;
    }

    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const application = await getApplication(profile.id, req.params.applicationId as string);
      if (!application) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }

      const { cvReviewed, coverLetterSkipped, ...details } = parsed.data;
      const input: ApplicationDetailsInput = { ...details };
      if (cvReviewed !== undefined) input.cvReviewedAt = cvReviewed ? new Date().toISOString() : undefined;
      if (coverLetterSkipped !== undefined) {
        input.coverLetterSkippedAt = coverLetterSkipped ? new Date().toISOString() : undefined;
      }
      const layoutId = input.layout ?? application.layout;
      const layout = await getLayout(layoutId);
      if (!layout) {
        res.status(400).json({ error: `Unknown layout "${layoutId}"` });
        return;
      }
      if (input.theme !== undefined) {
        if (!(await isValidThemeForLayout(layoutId, input.theme))) {
          res.status(400).json({ error: `Unknown theme "${input.theme}" for layout "${layoutId}"` });
          return;
        }
      } else if (input.layout !== undefined && !(await isValidThemeForLayout(layoutId, application.theme))) {
        const firstTheme = layout.themes[0]?.id;
        if (firstTheme) input.theme = firstTheme;
      }

      const updated = await updateApplicationDetails(profile.id, application.id, input);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  },
);

profilesRouter.delete(
  '/:id/applications/:applicationId',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      if (!(await deleteApplication(profile.id, req.params.applicationId as string))) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

// Renders the posted (possibly unsaved) cover letter with the application's
// own layout, theme and language through the real LaTeX pipeline -- the
// counterpart of `POST /:id/cv/preview` for the cover-letter editor's
// "Real PDF preview". Nothing is persisted.
profilesRouter.post(
  '/:id/applications/:applicationId/cover-letter/preview',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    const parsed = coverLetterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cover letter data', details: parsed.error.flatten() });
      return;
    }
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const application = await getApplication(profile.id, req.params.applicationId as string);
      if (!application) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      const theme = await getThemeDefinition(application.layout, application.theme);
      if (!theme) {
        res.status(400).json({ error: 'Unknown layout or theme' });
        return;
      }
      try {
        const pdf = await renderCoverLetterToPdf(
          profile,
          parsed.data,
          application.language,
          application.layout,
          theme.colors,
        );
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', contentDispositionHeader('Anschreiben-Vorschau.pdf', 'inline'));
        res.send(pdf);
      } catch (err) {
        console.error('Cover letter preview failed:', err);
        res.status(500).json({ error: 'Could not generate the preview' });
      }
    } catch (err) {
      next(err);
    }
  },
);

// C2: cover letters are optional and independent of the CV -- an Application
// without one remains fully functional. `PUT` upserts (creates on first
// save, overwrites afterwards) rather than distinguishing POST/PUT, since
// there is exactly one cover letter per application. `DELETE` lets the user
// remove one again without an explicit acceptance criterion demanding it,
// but it is the natural counterpart to an optional field.
profilesRouter.put(
  '/:id/applications/:applicationId/cover-letter',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    const parsed = coverLetterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cover letter data', details: parsed.error.flatten() });
      return;
    }

    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const updated = await updateCoverLetter(profile.id, req.params.applicationId as string, parsed.data);
      if (!updated) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.json(updated.coverLetter);
    } catch (err) {
      next(err);
    }
  },
);

profilesRouter.delete(
  '/:id/applications/:applicationId/cover-letter',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const updated = await removeCoverLetter(profile.id, req.params.applicationId as string);
      if (!updated) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

// C3: per-application CV override. `cvOverride` is an independent deep copy
// of a CvDocument -- these routes never mutate `profile.baseCv` directly
// (only `promote-to-profile` does, and only via `profileStore.updateBaseCv`,
// mirroring the "explicit promote-to-profile action" carve-out documented on
// `Application.cvOverride` in packages/shared/src/types.ts).

profilesRouter.get(
  '/:id/applications/:applicationId/effective-cv',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const effectiveCv = await getEffectiveCv(profile.id, req.params.applicationId as string, profile.baseCv);
      if (!effectiveCv) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.json(effectiveCv);
    } catch (err) {
      next(err);
    }
  },
);

// Creates `cvOverride` as a deep copy of the *current* `profile.baseCv`.
// Calling this again while an override already exists overwrites it with a
// fresh copy of the profile CV rather than 409ing -- see the design-decision
// comment on `createCvOverride` in applicationStore.ts.
profilesRouter.post(
  '/:id/applications/:applicationId/cv-override',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const updated = await createCvOverride(profile.id, req.params.applicationId as string, profile.baseCv);
      if (!updated) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.status(201).json(updated.cvOverride);
    } catch (err) {
      next(err);
    }
  },
);

// Strictly requires an override to already exist -- see the design-decision
// comment on `updateCvOverride` in applicationStore.ts (no implicit upsert).
profilesRouter.put(
  '/:id/applications/:applicationId/cv-override',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    const parsed = cvDocumentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CV document', details: parsed.error.flatten() });
      return;
    }

    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const result = await updateCvOverride(profile.id, req.params.applicationId as string, parsed.data);
      if (result.status === 'not-found') {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      if (result.status === 'no-override') {
        res.status(404).json({ error: 'No cvOverride exists for this application yet' });
        return;
      }
      res.json(result.application.cvOverride);
    } catch (err) {
      next(err);
    }
  },
);

profilesRouter.delete(
  '/:id/applications/:applicationId/cv-override',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const updated = await removeCvOverride(profile.id, req.params.applicationId as string);
      if (!updated) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.status(204).end();
    } catch (err) {
      next(err);
    }
  },
);

profilesRouter.post(
  '/:id/applications/:applicationId/cv-override/promote-to-profile',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const result = await promoteCvOverrideToProfile(req.params.id as string, req.params.applicationId as string);
      if (result.status === 'application-not-found') {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      if (result.status === 'profile-not-found') {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      if (result.status === 'no-override') {
        res.status(404).json({ error: 'No cvOverride to promote' });
        return;
      }
      res.json(result.application);
    } catch (err) {
      next(err);
    }
  },
);

// F1: read-only overview of everything a bundle (F2/F4) could later draw
// from -- CV/cover-letter availability plus the profile's attachment
// library. Does not itself create/modify anything, so a plain GET.
profilesRouter.get(
  '/:id/applications/:applicationId/documents/sources',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const sources = await getDocumentSources(profile.id, req.params.applicationId as string, profile.baseCv);
      if (!sources) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      res.json(sources);
    } catch (err) {
      next(err);
    }
  },
);

// F2: replaces `application.bundles` wholesale, same "replace the whole
// document" pattern as PUT .../cv and PUT .../cv-override. Order within a
// bundle's `sources` array *is* the page order the later PDF export (F4)
// will use -- there is no separate ordering endpoint.
profilesRouter.put(
  '/:id/applications/:applicationId/bundles',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    const parsed = documentBundlesSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid bundles', details: parsed.error.flatten() });
      return;
    }

    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const result = await updateBundles(profile.id, req.params.applicationId as string, parsed.data);
      if (result.status === 'not-found') {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      if (result.status === 'invalid-attachment-ref') {
        res.status(400).json({ error: 'One or more bundles reference an attachment that does not belong to this profile' });
        return;
      }
      res.json(result.application.bundles);
    } catch (err) {
      next(err);
    }
  },
);

// ---------- F4/F3: PDF export ----------
//
// `GET .../export` is the implicit MVP default bundle (`[cv, coverLetter?]`,
// no user-defined `DocumentBundle` involved); `GET .../bundles/:bundleId/export`
// exports one of `application.bundles` by id, using its own `outputFileName`
// (F3). Both share `respondWithExport` below, which is also where
// `renderCvToPdf`/`renderCoverLetterToPdf` LaTeX-compile failures (see the
// comments on those functions -- their error messages contain an internal
// temp-directory path) get caught and turned into a generic client-facing
// message; the detailed error is logged server-side only via
// `console.error`, never forwarded as-is.
//
// `bundleId` is deliberately NOT run through `validateUuidParam`: unlike
// `:id`/`:applicationId`, it is never used to build a filesystem path (it is
// just looked up in the already-loaded `application.bundles` array) and, per
// `frontend/src/state/id.ts`, is not guaranteed to be a UUID in the first
// place (it falls back to a non-UUID id when `crypto.randomUUID` is
// unavailable). A non-matching id simply 404s via the `.find` below.

/** Shared response logic for both export routes below: renders `sources` via
 * `renderBundleToPdf`, then either streams the resulting PDF or responds
 * with an appropriate error status -- 422 for `EmptyExportError` (a bundle
 * that resolved to zero pages; its message is safe to show as-is), 500 with
 * a generic message for anything else (most notably a `latexmk` compile
 * failure, whose real error is logged server-side only). */
export const SKIPPED_SOURCES_HEADER = 'X-Cartella-Skipped-Sources';

async function respondWithExport(
  res: Response,
  profile: Profile,
  application: Application,
  effectiveCv: CvDocument,
  sources: BundleSourceRef[],
  fileName: string,
): Promise<void> {
  try {
    const { pdf, skipped } = await renderBundleToPdf(profile, application, effectiveCv, sources);
    res.setHeader('Content-Type', 'application/pdf');
    // Sources that had to be left out (deleted attachment, password-protected
    // or corrupt PDF), so the UI can say which document is missing instead
    // of handing over an incomplete bundle without a word. JSON of
    // `{ source, reason }[]`; plain ASCII (kinds, UUIDs, reason codes).
    res.setHeader(SKIPPED_SOURCES_HEADER, JSON.stringify(skipped));
    // Progress bookkeeping only -- never fail the download over it.
    await markExported(profile.id, application.id).catch((err) => console.warn('Could not record export:', err));
    res.setHeader('Content-Disposition', contentDispositionHeader(fileName, 'attachment'));
    res.send(pdf);
  } catch (err) {
    if (err instanceof EmptyExportError) {
      res.status(422).json({ error: err.message });
      return;
    }
    console.error('Document export failed:', err);
    res.status(500).json({ error: 'Could not generate the document' });
  }
}

profilesRouter.get(
  '/:id/applications/:applicationId/export',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const application = await getApplication(profile.id, req.params.applicationId as string);
      if (!application) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      const effectiveCv = await getEffectiveCv(profile.id, application.id, profile.baseCv);
      if (!effectiveCv) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }

      // C2: no cover-letter-is-mandatory rule -- the implicit default bundle
      // simply omits that source when none exists.
      const sources: BundleSourceRef[] = [
        { kind: 'cv' },
        ...(application.coverLetter ? [{ kind: 'coverLetter' as const }] : []),
      ];
      await respondWithExport(res, profile, application, effectiveCv, sources, defaultExportFileName(application));
    } catch (err) {
      next(err);
    }
  },
);

profilesRouter.get(
  '/:id/applications/:applicationId/bundles/:bundleId/export',
  validateUuidParam('id'),
  validateUuidParam('applicationId'),
  async (req, res, next) => {
    try {
      const profile = await getProfile(req.params.id as string);
      if (!profile) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      const application = await getApplication(profile.id, req.params.applicationId as string);
      if (!application) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }
      const bundle = application.bundles.find((b) => b.id === req.params.bundleId);
      if (!bundle) {
        res.status(404).json({ error: 'Bundle not found' });
        return;
      }
      const effectiveCv = await getEffectiveCv(profile.id, application.id, profile.baseCv);
      if (!effectiveCv) {
        res.status(404).json({ error: 'Application not found' });
        return;
      }

      await respondWithExport(
        res,
        profile,
        application,
        effectiveCv,
        bundle.sources,
        ensurePdfFileName(bundle.outputFileName),
      );
    } catch (err) {
      next(err);
    }
  },
);
