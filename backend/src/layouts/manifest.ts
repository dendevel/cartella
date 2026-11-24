// Schema of a layout's `layout.json` (docs/LAYOUTS.md, "Manifest").
import { z } from 'zod';

/** Layout interface versions this Cartella build can render. */
export const SUPPORTED_API_VERSIONS = [1] as const;

export const LAYOUT_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
/** LaTeX class names: also used as file names, so no paths or specials. */
const CLASS_NAME_REGEX = /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
const SLOT_KEY_REGEX = /^[a-z][a-z0-9]*$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

const localized = z.object({ de: z.string().trim().min(1).max(200), en: z.string().trim().min(1).max(200) });
const localizedLong = z.object({ de: z.string().max(1000), en: z.string().max(1000) });
const documentSchema = z.object({ class: z.string().regex(CLASS_NAME_REGEX).max(64) });

export const layoutManifestSchema = z
  .object({
    apiVersion: z.number().int(),
    id: z.string().regex(LAYOUT_ID_REGEX).max(64),
    version: z.string().trim().min(1).max(32),
    name: localized,
    description: localizedLong.optional(),
    author: z.string().max(200).optional(),
    license: z.string().max(100).optional(),
    documents: z.object({ cv: documentSchema, coverLetter: documentSchema.optional() }),
    columns: z.union([z.tuple([z.literal('sidebar'), z.literal('main')]), z.tuple([z.literal('main')])]),
    photo: z.boolean().default(false),
    colors: z
      .array(
        z.object({
          key: z.string().regex(SLOT_KEY_REGEX).max(32),
          label: localized,
          hint: localizedLong.optional(),
        }),
      )
      .min(1)
      .max(12),
    themes: z
      .array(
        z.object({
          id: z.string().regex(LAYOUT_ID_REGEX).max(64),
          name: localized,
          colors: z.record(z.string(), z.string().regex(HEX_COLOR_REGEX)),
        }),
      )
      .min(1)
      .max(50),
    texPackages: z.array(z.string().max(64)).optional(),
  })
  .superRefine((m, ctx) => {
    if (!(SUPPORTED_API_VERSIONS as readonly number[]).includes(m.apiVersion)) {
      ctx.addIssue({ code: 'custom', path: ['apiVersion'], message: `Unsupported layout API version ${m.apiVersion}` });
    }
    const keys = m.colors.map((c) => c.key);
    if (new Set(keys).size !== keys.length) {
      ctx.addIssue({ code: 'custom', path: ['colors'], message: 'Duplicate color slot key' });
    }
    const themeIds = m.themes.map((t) => t.id);
    if (new Set(themeIds).size !== themeIds.length) {
      ctx.addIssue({ code: 'custom', path: ['themes'], message: 'Duplicate theme id' });
    }
    m.themes.forEach((theme, i) => {
      const missing = keys.filter((k) => !(k in theme.colors));
      const unknown = Object.keys(theme.colors).filter((k) => !keys.includes(k));
      if (missing.length || unknown.length) {
        ctx.addIssue({
          code: 'custom',
          path: ['themes', i, 'colors'],
          message: `Theme colors must match the color slots (missing: ${missing.join(', ') || '-'}, unknown: ${unknown.join(', ') || '-'})`,
        });
      }
    });
  });

export type LayoutManifest = z.infer<typeof layoutManifestSchema>;
