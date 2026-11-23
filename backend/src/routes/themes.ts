import { Router } from 'express';
import { z } from 'zod';
import { themeColorsSchema } from '../schemas/themeColors.js';
import {
  createCustomTheme,
  deleteCustomTheme,
  updateCustomTheme,
} from '../services/themeStore.js';
import { colorSlotMismatch, getLayout } from '../services/layoutRegistry.js';

// E2: mounted at /api/layouts/:layoutId/themes with `{ mergeParams: true }`
// so `req.params.layoutId` is visible below. `layoutId` is NOT run through
// `validateUuidParam` -- it is a fixed, human-readable registry id (like
// `"cartella-classic"`), never a server-generated UUID for a *new* path (see
// `utils/uuid.ts`'s own doc comment on when that middleware applies). It is
// still never trusted blindly for a filesystem path: every handler below
// resolves it via `getLayout`/`getThemeDefinition` first, which only ever
// matches one of the small, fixed set of layouts actually registered in
// `layoutRegistry.ts` -- an unregistered id 404s before `themeStore.ts` is
// ever touched. `themeId`, in contrast, IS always a server-generated UUID
// once it identifies a custom theme (`themeStore.createCustomTheme` mints it
// via `randomUUID()`, same as every other store) -- but a request may
// legitimately reference a *built-in* theme id here too (e.g.
// `sourceThemeId` when duplicating, or PUT/DELETE against a built-in id,
// which must 400/403 with a clear message rather than a generic
// `validateUuidParam` 400) -- so the id shape is checked implicitly, via the
// registry lookup, rather than with that middleware.
//
// `labelDe`/`labelEn` are genuine user free text but are never interpolated
// into generated `.tex` anywhere (`ThemeDefinition.labelDe/labelEn` only
// ever reach a `<option>` label in the frontend's `LayoutPicker`/
// `ThemeEditor`) -- so `texEscape` does not apply to them, unlike every
// string that ends up inside a `.tex` file.
export const themesRouter = Router({ mergeParams: true });

type LayoutParams = { layoutId: string };
type LayoutThemeParams = { layoutId: string; themeId: string };

const duplicateThemeSchema = z.object({
  sourceThemeId: z.string().trim().min(1, 'sourceThemeId is required'),
  labelDe: z.string().trim().min(1, 'labelDe is required'),
  labelEn: z.string().trim().min(1, 'labelEn is required'),
});

/** POST /api/layouts/:layoutId/themes -- forks `sourceThemeId` (built-in or
 * already-custom) into a brand-new `builtIn: false` theme, starting from its
 * current colors. */
themesRouter.post('/', async (req, res, next) => {
  const { layoutId } = req.params as LayoutParams;
  const parsed = duplicateThemeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid theme data', details: parsed.error.flatten() });
    return;
  }

  try {
    const layout = await getLayout(layoutId);
    if (!layout) {
      res.status(404).json({ error: `Unknown layout "${layoutId}"` });
      return;
    }
    const source = layout.themes.find((theme) => theme.id === parsed.data.sourceThemeId);
    if (!source) {
      res.status(404).json({ error: `Unknown theme "${parsed.data.sourceThemeId}" for layout "${layoutId}"` });
      return;
    }

    const created = await createCustomTheme(layoutId, {
      colors: source.colors,
      labelDe: parsed.data.labelDe,
      labelEn: parsed.data.labelEn,
    });
    res.status(201).json(created);
  } catch (err) {
    next(err);
  }
});

/** PUT /api/layouts/:layoutId/themes/:themeId -- overwrites an existing
 * custom theme's colors. Rejects (400) any attempt to edit a `builtIn: true`
 * theme -- presets are read-only originals, "Duplicate" (the POST above)
 * is the only way to get an editable copy of one. */
themesRouter.put('/:themeId', async (req, res, next) => {
  const { layoutId, themeId } = req.params as LayoutThemeParams;
  const parsed = themeColorsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid theme colors', details: parsed.error.flatten() });
    return;
  }

  try {
    const layout = await getLayout(layoutId);
    if (!layout) {
      res.status(404).json({ error: `Unknown layout "${layoutId}"` });
      return;
    }
    const target = layout.themes.find((theme) => theme.id === themeId);
    if (!target) {
      res.status(404).json({ error: `Unknown theme "${themeId}" for layout "${layoutId}"` });
      return;
    }
    if (target.builtIn) {
      res.status(400).json({ error: 'Built-in themes cannot be edited -- duplicate it first.' });
      return;
    }
    const mismatch = colorSlotMismatch(layout, parsed.data);
    if (mismatch) {
      res.status(400).json({ error: 'Invalid theme colors', details: { formErrors: [mismatch] } });
      return;
    }

    const updated = await updateCustomTheme(layoutId, themeId, parsed.data);
    if (!updated) {
      // Should not normally happen (the registry lookup above already found
      // it), but the theme could have been deleted between that lookup and
      // this write -- report the same 404 rather than a 500.
      res.status(404).json({ error: `Unknown theme "${themeId}" for layout "${layoutId}"` });
      return;
    }
    res.json(updated);
  } catch (err) {
    next(err);
  }
});

/** DELETE /api/layouts/:layoutId/themes/:themeId -- same built-in guard as
 * PUT above. Not an explicit backlog requirement, but a pragmatic addition
 * (E2's suggestion): a user who duplicated a theme by mistake, or no longer
 * wants a custom one, should be able to remove it again. */
themesRouter.delete('/:themeId', async (req, res, next) => {
  const { layoutId, themeId } = req.params as LayoutThemeParams;

  try {
    const layout = await getLayout(layoutId);
    if (!layout) {
      res.status(404).json({ error: `Unknown layout "${layoutId}"` });
      return;
    }
    const target = layout.themes.find((theme) => theme.id === themeId);
    if (!target) {
      res.status(404).json({ error: `Unknown theme "${themeId}" for layout "${layoutId}"` });
      return;
    }
    if (target.builtIn) {
      res.status(400).json({ error: 'Built-in themes cannot be deleted.' });
      return;
    }

    const deleted = await deleteCustomTheme(layoutId, themeId);
    if (!deleted) {
      res.status(404).json({ error: `Unknown theme "${themeId}" for layout "${layoutId}"` });
      return;
    }
    res.status(204).end();
  } catch (err) {
    next(err);
  }
});
