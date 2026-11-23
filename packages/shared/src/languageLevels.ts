import type { CefrLevel, EntryItem, Language } from './types.js';

export const CEFR_LEVELS: readonly CefrLevel[] = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

/** Number of pictogram steps in the languages section (dots or bar). */
export const LANGUAGE_LEVEL_MAX = 4;

/** CEFR level -> filled pictogram steps out of `LANGUAGE_LEVEL_MAX`:
 * A1/A2 = 1, B1/B2 = 2, C1 = 3, C2 = 4. */
export function cefrToLevel(cefr: CefrLevel): number {
  switch (cefr) {
    case 'A1':
    case 'A2':
      return 1;
    case 'B1':
    case 'B2':
      return 2;
    case 'C1':
      return 3;
    case 'C2':
      return 4;
  }
}

export function nativeLabel(language: Language): string {
  return language === 'en' ? 'Mother Tongue' : 'Muttersprache';
}

const NATIVE_NOTES = /^(muttersprache|mother ?tongue|native( speaker)?)$/i;

function parseCefr(note: string | undefined): CefrLevel | undefined {
  const upper = note?.trim().toUpperCase();
  return CEFR_LEVELS.find((level) => level === upper);
}

export interface ResolvedLanguageEntry {
  cefr?: CefrLevel;
  native: boolean;
  /** Free-text notes that are neither a CEFR level nor "Muttersprache". */
  noteDe?: string;
  noteEn?: string;
}

/** Reads `cefr`/`native` from a language entry. Entries saved before those
 * fields existed kept the CEFR level ("C2") or "Muttersprache" in the free
 * note; such notes are picked up here so old CVs render the new layout
 * without a data migration. */
export function resolveLanguageEntry(entry: EntryItem): ResolvedLanguageEntry {
  let { cefr, noteDe, noteEn } = entry;
  let native = entry.native ?? false;

  if (!cefr) {
    cefr = parseCefr(noteDe) ?? parseCefr(noteEn);
    if (cefr) {
      if (parseCefr(noteDe)) noteDe = undefined;
      if (parseCefr(noteEn)) noteEn = undefined;
    }
  }
  if (entry.native === undefined && (NATIVE_NOTES.test(noteDe?.trim() ?? '') || NATIVE_NOTES.test(noteEn?.trim() ?? ''))) {
    native = true;
  }
  if (native) {
    if (NATIVE_NOTES.test(noteDe?.trim() ?? '')) noteDe = undefined;
    if (NATIVE_NOTES.test(noteEn?.trim() ?? '')) noteEn = undefined;
  }
  return { cefr, native, noteDe: noteDe || undefined, noteEn: noteEn || undefined };
}
