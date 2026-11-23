import { useCallback, useEffect, useState } from 'react';
import type { MessageKey } from '../i18n/index.js';

// App appearance ("Appearance"): light/dark mode, accent colour, corner
// style and text size. Only affects the app's own UI -- never the CV/PDF
// design, which has its own themes. Stored per device in localStorage and
// applied as attributes/custom properties on <html> (see styles/app.css).

export type ColorMode = 'system' | 'light' | 'dark';
export type CornerStyle = 'round' | 'soft' | 'square';
export type TextSize = 'compact' | 'normal' | 'large';

export interface Appearance {
  mode: ColorMode;
  accent: string;
  corners: CornerStyle;
  textSize: TextSize;
}

export const ACCENT_PRESETS: Array<{ name: MessageKey; value: string }> = [
  { name: 'accent.fir', value: '#17483f' },
  { name: 'accent.petrol', value: '#0e6474' },
  { name: 'accent.blue', value: '#2453a6' },
  { name: 'accent.indigo', value: '#4b3fa8' },
  { name: 'accent.aubergine', value: '#6b2f5f' },
  { name: 'accent.rust', value: '#9a3d1f' },
  { name: 'accent.graphite', value: '#353d47' },
];

export const DEFAULT_APPEARANCE: Appearance = {
  mode: 'system',
  accent: ACCENT_PRESETS[0].value,
  corners: 'round',
  textSize: 'normal',
};

const STORAGE_KEY = 'cartella.appearance';
const CHANGE_EVENT = 'cartella:appearance';

const isHexColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export function readAppearance(): Appearance {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_APPEARANCE;
    const parsed = JSON.parse(raw) as Partial<Appearance>;
    return {
      mode: parsed.mode === 'light' || parsed.mode === 'dark' ? parsed.mode : 'system',
      accent: isHexColor(parsed.accent) ? parsed.accent : DEFAULT_APPEARANCE.accent,
      corners: parsed.corners === 'soft' || parsed.corners === 'square' ? parsed.corners : 'round',
      textSize: parsed.textSize === 'compact' || parsed.textSize === 'large' ? parsed.textSize : 'normal',
    };
  } catch {
    return DEFAULT_APPEARANCE;
  }
}

/** Text colour that stays readable on the given (light-mode) accent. */
export function onAccentColor(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.36 ? '#10181d' : '#ffffff';
}

export function applyAppearance(appearance: Appearance, root: HTMLElement = document.documentElement) {
  if (appearance.mode === 'system') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', appearance.mode);
  root.dataset.corners = appearance.corners;
  root.dataset.textSize = appearance.textSize;
  root.style.setProperty('--user-accent', appearance.accent);
  root.style.setProperty('--user-on-accent', onAccentColor(appearance.accent));
}

export function saveAppearance(appearance: Appearance) {
  applyAppearance(appearance);
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
  } catch {
    // Not persisted (e.g. storage blocked) -- still applied for this session.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** Current appearance plus a setter that applies and stores a change. */
export function useAppearance(): [Appearance, (patch: Partial<Appearance>) => void] {
  const [appearance, setAppearance] = useState<Appearance>(readAppearance);

  useEffect(() => {
    const sync = () => setAppearance(readAppearance());
    window.addEventListener(CHANGE_EVENT, sync);
    return () => window.removeEventListener(CHANGE_EVENT, sync);
  }, []);

  const update = useCallback((patch: Partial<Appearance>) => {
    const next = { ...readAppearance(), ...patch };
    saveAppearance(next);
    setAppearance(next);
  }, []);

  return [appearance, update];
}
