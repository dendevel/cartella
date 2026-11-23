import { describe, expect, it } from 'vitest';
import { cefrToLevel, resolveLanguageEntry, type LanguagesSection } from '@cartella/shared';
import { renderSection } from '../layouts/texDocument.js';

const noPersonalData = { firstName: '', lastName: '' };
const renderLanguagesSection = (section: LanguagesSection, language: 'de' | 'en') =>
  renderSection(section, noPersonalData, language);

const base = { id: 'x', labelDe: 'Deutsch', labelEn: 'German' };

describe('language levels', () => {
  it('maps CEFR levels onto 4 steps', () => {
    expect(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((l) => cefrToLevel(l as never))).toEqual([1, 1, 2, 2, 3, 4]);
  });

  it('reads explicit cefr/native fields', () => {
    expect(resolveLanguageEntry({ ...base, cefr: 'C2', native: true, noteDe: 'Latinum' })).toEqual({
      cefr: 'C2',
      native: true,
      noteDe: 'Latinum',
      noteEn: undefined,
    });
  });

  it('picks up CEFR and "Muttersprache" from legacy free-text notes', () => {
    expect(resolveLanguageEntry({ ...base, level: 5, noteDe: 'c1', noteEn: 'C1' })).toEqual({
      cefr: 'C1',
      native: false,
      noteDe: undefined,
      noteEn: undefined,
    });
    expect(resolveLanguageEntry({ ...base, noteDe: 'Muttersprache', noteEn: 'Mother Tongue' }).native).toBe(true);
    expect(resolveLanguageEntry({ ...base, native: false, noteDe: 'Muttersprache' }).native).toBe(false);
  });

  it('passes name, CEFR, level steps and the native flag to the layout', () => {
    const section: LanguagesSection = {
      id: 's',
      type: 'languages',
      titleDe: 'Sprachen',
      titleEn: 'Languages',
      enabled: true,
      column: 'sidebar',
      displayStyle: 'dots',
      entries: [
        { ...base, cefr: 'C2' },
        { id: 'cz', labelDe: 'Italienisch', labelEn: 'Italian', cefr: 'C2', native: true },
        { id: 'fr', labelDe: 'Französisch', labelEn: 'French', cefr: 'B2' },
        { id: 'la', labelDe: 'Latinum', labelEn: 'Latin' },
      ],
    };
    const tex = renderLanguagesSection(section, 'de');
    expect(tex).toContain('\\begin{cvlanguages}{dots}');
    expect(tex).toContain('\\cvlanguage{Deutsch}{C2}{4}{4}{0}{}');
    expect(tex).toContain('\\cvlanguage{Italienisch}{C2}{}{4}{1}{}');
    expect(tex).toContain('\\cvlanguage{Französisch}{B2}{2}{4}{0}{}');
    expect(tex).toContain('\\cvlanguage{Latinum}{}{}{4}{0}{}');
    expect(renderLanguagesSection({ ...section, displayStyle: 'bars' }, 'de')).toContain('\\begin{cvlanguages}{bars}');
    expect(renderLanguagesSection({ ...section, displayStyle: 'tags' }, 'en')).toContain('\\cvtag{Italian (C2, Mother Tongue)}');
  });
});
