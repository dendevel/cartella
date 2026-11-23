import { afterEach, describe, expect, it } from 'vitest';
import { applyAppearance, DEFAULT_APPEARANCE, onAccentColor, readAppearance, saveAppearance } from './appearance.js';

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.removeAttribute('data-theme');
});

describe('appearance', () => {
  it('falls back to defaults for missing or invalid stored values', () => {
    expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
    window.localStorage.setItem('cartella.appearance', JSON.stringify({ mode: 'neon', accent: 'red', corners: 'square' }));
    expect(readAppearance()).toEqual({ ...DEFAULT_APPEARANCE, corners: 'square' });
    window.localStorage.setItem('cartella.appearance', '{not json');
    expect(readAppearance()).toEqual(DEFAULT_APPEARANCE);
  });

  it('stores a change and applies it to <html>', () => {
    saveAppearance({ mode: 'dark', accent: '#2453a6', corners: 'soft', textSize: 'large' });
    const root = document.documentElement;
    expect(root.dataset.theme).toBe('dark');
    expect(root.dataset.corners).toBe('soft');
    expect(root.dataset.textSize).toBe('large');
    expect(root.style.getPropertyValue('--user-accent')).toBe('#2453a6');
    expect(readAppearance().mode).toBe('dark');

    applyAppearance({ ...DEFAULT_APPEARANCE, mode: 'system' });
    expect(root.hasAttribute('data-theme')).toBe(false);
  });

  it('picks readable text on the accent colour', () => {
    expect(onAccentColor('#17483f')).toBe('#ffffff');
    expect(onAccentColor('#f5d742')).toBe('#10181d');
  });
});
