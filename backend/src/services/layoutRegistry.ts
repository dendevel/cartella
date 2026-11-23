// The layouts and themes the API offers: every loadable layout
// (`layouts/registry.ts`) with its built-in theme presets followed by the
// user's custom themes for that layout (`themeStore.ts`).
import type { LayoutDefinition, LayoutProblem, ThemeColors, ThemeDefinition } from '@cartella/shared';
import { scanLayouts, type LoadedLayout } from '../layouts/registry.js';
import { listCustomThemes } from './themeStore.js';

async function toDefinition({ manifest, source }: LoadedLayout): Promise<LayoutDefinition> {
  const builtInThemes: ThemeDefinition[] = manifest.themes.map((theme) => ({
    id: theme.id,
    labelDe: theme.name.de,
    labelEn: theme.name.en,
    colors: theme.colors,
    builtIn: true,
  }));
  return {
    id: manifest.id,
    labelDe: manifest.name.de,
    labelEn: manifest.name.en,
    descriptionDe: manifest.description?.de,
    descriptionEn: manifest.description?.en,
    version: manifest.version,
    author: manifest.author,
    license: manifest.license,
    source,
    columns: [...manifest.columns],
    photo: manifest.photo,
    coverLetter: Boolean(manifest.documents.coverLetter),
    colorSlots: manifest.colors.map((slot) => ({
      key: slot.key,
      labelDe: slot.label.de,
      labelEn: slot.label.en,
      hintDe: slot.hint?.de,
      hintEn: slot.hint?.en,
    })),
    themes: [...builtInThemes, ...(await listCustomThemes(manifest.id))],
  };
}

export async function listLayouts(): Promise<LayoutDefinition[]> {
  const { layouts } = await scanLayouts();
  return Promise.all(layouts.map(toDefinition));
}

/** Layout folders that were found but could not be loaded. */
export async function listLayoutProblems(): Promise<LayoutProblem[]> {
  return (await scanLayouts()).problems;
}

export async function getLayout(layoutId: string): Promise<LayoutDefinition | undefined> {
  const { layouts } = await scanLayouts();
  const layout = layouts.find((l) => l.manifest.id === layoutId);
  return layout ? toDefinition(layout) : undefined;
}

/** True iff `themeId` is one of the layout's themes (built-in or custom);
 * false for an unknown layout as well. */
export async function isValidThemeForLayout(layoutId: string, themeId: string): Promise<boolean> {
  const layout = await getLayout(layoutId);
  return Boolean(layout?.themes.some((theme) => theme.id === themeId));
}

export async function getThemeDefinition(layoutId: string, themeId: string): Promise<ThemeDefinition | undefined> {
  const layout = await getLayout(layoutId);
  return layout?.themes.find((theme) => theme.id === themeId);
}

/** Problems with `colors` for this layout: every slot must be present, no
 * unknown keys. Hex format is checked by the request schema. Returns null
 * when the colours fit. */
export function colorSlotMismatch(layout: LayoutDefinition, colors: ThemeColors): string | null {
  const keys = layout.colorSlots.map((slot) => slot.key);
  const missing = keys.filter((key) => !(key in colors));
  const unknown = Object.keys(colors).filter((key) => !keys.includes(key));
  if (!missing.length && !unknown.length) return null;
  return `Colors do not match the layout's color slots (missing: ${missing.join(', ') || '-'}, unknown: ${unknown.join(', ') || '-'})`;
}
