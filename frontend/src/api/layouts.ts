import type { Language, LayoutDefinition, LayoutProblem, ThemeColors, ThemeDefinition } from '@cartella/shared';
import { t } from '../i18n/index.js';
import { localizeServerError } from '../i18n/serverErrors.js';

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const body = (await res.json()) as { error?: string };
    return body.error ? localizeServerError(body.error) : fallback;
  } catch {
    return fallback;
  }
}

// The sole source of layouts and themes in the frontend; nothing is
// hardcoded.
export async function listLayouts(): Promise<LayoutDefinition[]> {
  const res = await fetch('/api/layouts');
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadLayouts', { status: res.status })));
  }
  return (await res.json()) as LayoutDefinition[];
}

/** Layout folders that exist but could not be loaded. */
export async function listLayoutProblems(): Promise<LayoutProblem[]> {
  const res = await fetch('/api/layouts/problems');
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.loadLayouts', { status: res.status })));
  }
  return (await res.json()) as LayoutProblem[];
}

/** Installs (or replaces) a layout from a .zip file. */
export async function installLayout(file: File): Promise<LayoutDefinition> {
  const body = new FormData();
  body.append('file', file);
  const res = await fetch('/api/layouts', { method: 'POST', body });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.installLayout', { status: res.status })));
  }
  return (await res.json()) as LayoutDefinition;
}

export async function removeLayout(layoutId: string): Promise<void> {
  const res = await fetch(`/api/layouts/${encodeURIComponent(layoutId)}`, { method: 'DELETE' });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.removeLayout', { status: res.status })));
  }
}

/** Renders the built-in sample CV with a theme's (possibly unsaved) colours
 * -- the preview on "CV designs". */
export async function renderDesignPreview(
  layoutId: string,
  options: { language: Language; theme?: string; themeColors?: ThemeColors },
): Promise<Blob> {
  const res = await fetch(`/api/layouts/${encodeURIComponent(layoutId)}/preview`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.preview', { status: res.status })));
  }
  return res.blob();
}

// E2: `ThemeEditor`'s "Duplicate" action -- forks `sourceThemeId` (built-in
// or already-custom) into a new, editable `builtIn: false` theme.
export async function duplicateTheme(
  layoutId: string,
  sourceThemeId: string,
  labelDe: string,
  labelEn: string,
): Promise<ThemeDefinition> {
  const res = await fetch(`/api/layouts/${encodeURIComponent(layoutId)}/themes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sourceThemeId, labelDe, labelEn }),
  });
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.duplicateTheme', { status: res.status })));
  }
  return (await res.json()) as ThemeDefinition;
}

// E2: `ThemeEditor`'s explicit "Save" action for a `builtIn: false`
// theme -- never called for a built-in one (the backend would reject it with
// 400 regardless, but the UI only ever shows the save button for custom
// themes to begin with, see ThemeEditor.tsx).
export async function updateTheme(
  layoutId: string,
  themeId: string,
  colors: ThemeColors,
): Promise<ThemeDefinition> {
  const res = await fetch(
    `/api/layouts/${encodeURIComponent(layoutId)}/themes/${encodeURIComponent(themeId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(colors),
    },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.saveTheme', { status: res.status })));
  }
  return (await res.json()) as ThemeDefinition;
}

export async function deleteTheme(layoutId: string, themeId: string): Promise<void> {
  const res = await fetch(
    `/api/layouts/${encodeURIComponent(layoutId)}/themes/${encodeURIComponent(themeId)}`,
    { method: 'DELETE' },
  );
  if (!res.ok) {
    throw new Error(await parseErrorMessage(res, t('api.deleteTheme', { status: res.status })));
  }
}
