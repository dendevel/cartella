import { useCallback, useSyncExternalStore } from 'react';
import { de, type MessageKey } from './de.js';
import { en } from './en.js';

// Language of the app's own UI (menus, buttons, hints). Independent of a
// CV's or application's content language (`Language` in the shared
// package), which decides what ends up in the PDF.
//
// "system" follows the OS/browser language: German if it's German, English
// if it's English, German otherwise. Stored per device in localStorage,
// like the rest of the "Darstellung" settings.

export type UiLanguage = 'de' | 'en';
export type LanguageSetting = 'system' | UiLanguage;
export type { MessageKey };

const MESSAGES: Record<UiLanguage, Record<MessageKey, string>> = { de, en };

const STORAGE_KEY = 'cartella.uiLanguage';
const CHANGE_EVENT = 'cartella:ui-language';

export function readLanguageSetting(): LanguageSetting {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'de' || raw === 'en' ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function systemLanguage(): UiLanguage {
  const preferred = typeof navigator === 'undefined' ? [] : navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferred) {
    const base = tag?.toLowerCase().split('-')[0];
    if (base === 'de' || base === 'en') return base;
  }
  return 'de';
}

export function currentLanguage(): UiLanguage {
  const setting = readLanguageSetting();
  return setting === 'system' ? systemLanguage() : setting;
}

export function applyLanguage(root: HTMLElement = document.documentElement) {
  root.lang = currentLanguage();
}

export function saveLanguageSetting(setting: LanguageSetting) {
  try {
    if (setting === 'system') window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, setting);
  } catch {
    // Not persisted (e.g. storage blocked).
  }
  applyLanguage();
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export type MessageParams = Record<string, string | number>;

/** Message `key` in `lang`, with `{name}` placeholders filled from `params`. */
export function translate(lang: UiLanguage, key: MessageKey, params?: MessageParams): string {
  const template = MESSAGES[lang][key] ?? de[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Translation in the current UI language, for code outside React
 * components (API error fallbacks, confirm dialogs). */
export function t(key: MessageKey, params?: MessageParams): string {
  return translate(currentLanguage(), key, params);
}

/** Locale for dates and numbers shown in the UI. */
export function uiLocale(lang: UiLanguage = currentLanguage()): string {
  return lang === 'en' ? 'en-GB' : 'de-DE';
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('languagechange', onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('languagechange', onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Current UI language; re-renders when it changes. */
export function useUiLanguage(): UiLanguage {
  return useSyncExternalStore(subscribe, currentLanguage, () => 'de');
}

/** Current language setting ("system", "de" or "en"). */
export function useLanguageSetting(): LanguageSetting {
  return useSyncExternalStore(subscribe, readLanguageSetting, () => 'system');
}

/** `t` bound to the current UI language, plus the language itself. */
export function useT() {
  const lang = useUiLanguage();
  const tr = useCallback((key: MessageKey, params?: MessageParams) => translate(lang, key, params), [lang]);
  return { t: tr, lang, locale: uiLocale(lang) };
}
