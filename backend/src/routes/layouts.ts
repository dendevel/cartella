import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type { Profile } from '@cartella/shared';
import { sampleCv, samplePersonalData } from '../fixtures/sampleCv.js';
import { renderCvToPdf } from '../layouts/render.js';
import { themeColorsSchema } from '../schemas/themeColors.js';
import { colorSlotMismatch, getLayout, getThemeDefinition, listLayoutProblems, listLayouts } from '../services/layoutRegistry.js';
import { contentDispositionHeader } from '../utils/contentDisposition.js';
import { installLayoutFromZip, LayoutInstallError, MAX_LAYOUT_ZIP_BYTES, removeUserLayout } from '../layouts/install.js';
import { listApplications } from '../services/applicationStore.js';
import { listProfiles } from '../services/profileStore.js';

// Layouts are discovered from folders (layouts/registry.ts); this router
// lists them, renders design previews, and installs/removes user layouts.
export const layoutsRouter = Router();

layoutsRouter.get('/', async (_req, res, next) => {
  try {
    res.json(await listLayouts());
  } catch (err) {
    next(err);
  }
});

/** Layout folders that were found but could not be loaded. */
layoutsRouter.get('/problems', async (_req, res, next) => {
  try {
    res.json(await listLayoutProblems());
  } catch (err) {
    next(err);
  }
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_LAYOUT_ZIP_BYTES, files: 1 } });

function uploadLayoutZip(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      res.status(413).json({ error: `The file exceeds the maximum size of ${MAX_LAYOUT_ZIP_BYTES / (1024 * 1024)} MB` });
      return;
    }
    res.status(400).json({ error: 'File upload failed' });
  });
}

/** POST /api/layouts -- installs (or replaces) a user layout from a .zip
 * (multipart field `file`). Responds with the installed layout. */
layoutsRouter.post('/', uploadLayoutZip, async (req, res, next) => {
  if (!req.file) {
    res.status(400).json({ error: 'No file uploaded' });
    return;
  }
  try {
    const id = await installLayoutFromZip(req.file.buffer);
    res.status(201).json(await getLayout(id));
  } catch (err) {
    if (err instanceof LayoutInstallError) {
      res.status(422).json({ error: err.message });
      return;
    }
    next(err);
  }
});

/** DELETE /api/layouts/:layoutId -- removes a user layout. Built-in layouts
 * cannot be removed, and neither can a layout an application still uses. */
layoutsRouter.delete('/:layoutId', async (req, res, next) => {
  const layoutId = String(req.params.layoutId);
  try {
    const layout = await getLayout(layoutId);
    if (!layout) {
      res.status(404).json({ error: `Unknown layout "${layoutId}"` });
      return;
    }
    if (layout.source === 'builtIn') {
      res.status(400).json({ error: 'Built-in layouts cannot be removed.' });
      return;
    }
    for (const profile of await listProfiles()) {
      if ((await listApplications(profile.id)).some((a) => a.layout === layoutId)) {
        res.status(409).json({ error: 'This layout is still used by an application.' });
        return;
      }
    }
    await removeUserLayout(layoutId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});

const designPreviewSchema = z.object({
  language: z.enum(['de', 'en']),
  theme: z.string().trim().min(1).optional(),
  /** Unsaved colours to render instead of the theme's stored ones. */
  themeColors: themeColorsSchema.optional(),
});

/** Not a UUID on purpose: the sample has no stored photo or profile data. */
const SAMPLE_PROFILE: Profile = {
  id: 'sample',
  displayName: 'Max Mustermann',
  personalData: samplePersonalData,
  baseCv: sampleCv,
  createdAt: new Date(0).toISOString(),
  updatedAt: new Date(0).toISOString(),
};

// Design preview on "CV designs": renders the built-in sample CV
// with a theme's (possibly unsaved) colours, so a design can be judged
// against a CV that actually has content. Nothing is persisted.
layoutsRouter.post('/:layoutId/preview', async (req, res, next) => {
  const parsed = designPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid preview request', details: parsed.error.flatten() });
    return;
  }
  try {
    const layout = await getLayout(String(req.params.layoutId));
    const themeId = parsed.data.theme ?? layout?.themes[0]?.id;
    const theme = layout && themeId ? await getThemeDefinition(layout.id, themeId) : null;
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
        SAMPLE_PROFILE,
        sampleCv,
        parsed.data.language,
        layout.id,
        parsed.data.themeColors ?? theme.colors,
      );
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', contentDispositionHeader('Design-Vorschau.pdf', 'inline'));
      res.send(pdf);
    } catch (err) {
      console.error('Design preview failed:', err);
      res.status(500).json({ error: 'Could not generate the preview' });
    }
  } catch (err) {
    next(err);
  }
});
