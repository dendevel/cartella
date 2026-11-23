// Builds the `main.tex` that Cartella hands to a layout (docs/LAYOUTS.md,
// "What a layout receives"). Everything here is layout-agnostic: it only
// emits the commands of the layout interface, already escaped and already in
// the target language. How those commands look is up to the layout's class.
import {
  cefrToLevel,
  displayDateRange,
  LANGUAGE_LEVEL_MAX,
  nativeLabel,
  resolveLanguageEntry,
  type AcademicsSection,
  type CertificatesSection,
  type CoverLetter,
  type CustomListSection,
  type CvDocument,
  type CvSection,
  type EntryDisplayStyle,
  type EntryItem,
  type ExperienceSection,
  type Language,
  type LanguagesSection,
  type PersonalData,
  type PersonalDataSection,
  type Profile,
  type SkillsSection,
  type TextBlockSection,
  type ThemeColors,
} from '@cartella/shared';
import { texEscape } from '../utils/texEscape.js';
import type { LayoutManifest } from './manifest.js';

/** Skill levels are entered on a 1-5 scale. */
const SKILL_LEVEL_MAX = 5;

const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function pick<T>(de: T, en: T, language: Language): T {
  return language === 'en' ? en : de;
}

function esc(de: string | undefined, en: string | undefined, language: Language): string {
  return texEscape(pick(de ?? '', en ?? '', language));
}

/** Escapes each non-empty part and joins them with a generator-authored
 * separator (not escaped). */
function joinEscaped(parts: (string | undefined)[], separator: string): string {
  return parts
    .filter((p): p is string => Boolean(p && p.trim().length > 0))
    .map((p) => texEscape(p))
    .join(separator);
}

/** `\cmd{a}{b}...`: every argument must already be escaped. */
function cmd(name: string, ...args: string[]): string {
  return `\\${name}${args.map((a) => `{${a}}`).join('')}`;
}

/** Validates the theme against the layout's colour slots and emits one
 * `\definecolor{cartella-<slot>}` per slot. A slot missing from the theme
 * falls back to the layout's default theme, so an older custom theme keeps
 * working when a layout gains a slot. Hex values are whitelisted, never
 * escaped: there is no meaningful escaped form of a colour. */
export function buildColorDefinitions(manifest: LayoutManifest, colors: ThemeColors): string {
  const fallback = manifest.themes[0]?.colors ?? {};
  return manifest.colors
    .map((slot) => {
      const value = colors[slot.key] ?? fallback[slot.key];
      if (typeof value !== 'string' || !HEX_COLOR_REGEX.test(value)) {
        throw new Error(`Invalid hex color for color slot "${slot.key}": ${JSON.stringify(value)}`);
      }
      return `\\definecolor{cartella-${slot.key}}{HTML}{${value.slice(1).toUpperCase()}}`;
    })
    .join('\n');
}

function babelLanguage(language: Language): string {
  return language === 'en' ? 'english' : 'ngerman';
}

/** Fixed strings a layout may need, in the target language. */
function labelDefinitions(language: Language): string {
  const labels: Record<string, [string, string]> = {
    page: ['Seite', 'Page'],
    thesis: ['Abschlussarbeit', 'Thesis'],
    native: [nativeLabel('de'), nativeLabel('en')],
    name: ['Name', 'Name'],
    location: ['Ort', 'Location'],
  };
  return Object.entries(labels)
    .map(([key, [de, en]]) => cmd('cvsetlabel', key, texEscape(pick(de, en, language))))
    .join('\n');
}

// ---------- CV sections ----------

function personalDataSection(section: PersonalDataSection, data: PersonalData, language: Language): string {
  const rows = [cmd('cvpersonalrow', texEscape(pick('Name', 'Name', language)), joinEscaped([data.firstName, data.lastName], ' '))];
  if (section.showLocation) {
    const location = joinEscaped([[data.postalCode, data.city].filter(Boolean).join(' '), data.country], ', ');
    if (location) rows.push(cmd('cvpersonalrow', texEscape(pick('Ort', 'Location', language)), location));
  }
  const contacts: [boolean | undefined, string, string | undefined][] = [
    [section.showEmail, 'email', data.email],
    [section.showPhone, 'phone', data.phone],
    [section.showLinkedin, 'linkedin', data.linkedin],
    [section.showXing, 'xing', data.xing],
    [section.showGithub, 'github', data.github],
  ];
  for (const [shown, kind, value] of contacts) {
    if (shown && value) rows.push(cmd('cvcontact', kind, texEscape(value)));
  }
  return ['\\begin{cvpersonal}', ...rows, '\\end{cvpersonal}'].join('\n');
}

function experienceSection(section: ExperienceSection, language: Language): string {
  const rows: string[] = [];
  for (const entry of section.entries) {
    rows.push(cmd('cvemployer', texEscape(displayDateRange(entry.employerDateRange, entry.employerPeriod, language)), texEscape(entry.employer)));
    for (const position of entry.positions) {
      const bullets = pick(position.bulletsDe, position.bulletsEn, language)
        .filter((b) => b.trim().length > 0)
        .map((b) => `\\item ${texEscape(b)}`)
        .join(' ');
      rows.push(
        cmd(
          'cvposition',
          texEscape(displayDateRange(position.dateRange, position.period, language)),
          esc(position.roleDe, position.roleEn, language),
          esc(position.subtitleDe, position.subtitleEn, language),
          bullets,
        ),
      );
    }
  }
  return ['\\begin{cvtimeline}', ...rows, '\\end{cvtimeline}'].join('\n');
}

function academicsSection(section: AcademicsSection, language: Language): string {
  const rows = section.degrees.map((degree) =>
    cmd(
      'cvdegree',
      texEscape(displayDateRange(degree.dateRange, degree.period, language)),
      esc(degree.institutionDe, degree.institutionEn, language),
      esc(degree.degreeDe, degree.degreeEn, language),
      texEscape(degree.grade ?? ''),
      esc(degree.fieldDe, degree.fieldEn, language),
      esc(degree.thesisDe, degree.thesisEn, language),
    ),
  );
  return ['\\begin{cvtimeline}', ...rows, '\\end{cvtimeline}'].join('\n');
}

function certificatesSection(section: CertificatesSection, language: Language): string {
  const rows = section.entries.map((entry) =>
    cmd('cvdated', texEscape(entry.date), esc(entry.titleDe, entry.titleEn, language), esc(entry.noteDe, entry.noteEn, language)),
  );
  return ['\\begin{cvdatedlist}', ...rows, '\\end{cvdatedlist}'].join('\n');
}

function labelWithNote(entry: EntryItem, language: Language): string {
  const label = esc(entry.labelDe, entry.labelEn, language);
  const note = pick(entry.noteDe ?? '', entry.noteEn ?? '', language);
  return note ? `${label} (${texEscape(note)})` : label;
}

/** One entry block in the given display style (skills, custom lists, and
 * languages in a non-level style). */
function entryBlock(entries: EntryItem[], style: EntryDisplayStyle, language: Language): string {
  if (entries.length === 0) return '';
  switch (style) {
    case 'dots':
    case 'bars':
      return [
        `\\begin{cvlevels}{${style}}`,
        ...entries.map((e) => cmd('cvlevel', esc(e.labelDe, e.labelEn, language), e.level ? String(e.level) : '', String(SKILL_LEVEL_MAX))),
        '\\end{cvlevels}',
      ].join('\n');
    case 'tags':
      return ['\\begin{cvtags}', ...entries.map((e) => cmd('cvtag', labelWithNote(e, language))), '\\end{cvtags}'].join('\n');
    case 'text':
      return ['\\begin{cvinline}', ...entries.map((e) => cmd('cvinlineitem', labelWithNote(e, language))), '\\end{cvinline}'].join('\n');
    case 'bullets':
      return ['\\begin{cvbullets}', ...entries.map((e) => `\\item ${labelWithNote(e, language)}`), '\\end{cvbullets}'].join('\n');
    default: {
      const _exhaustive: never = style;
      throw new Error(`Unhandled EntryDisplayStyle: ${String(_exhaustive)}`);
    }
  }
}

function groupsSection(section: SkillsSection | CustomListSection, language: Language): string {
  return section.groups
    .map((group) => [cmd('cvgroup', esc(group.titleDe, group.titleEn, language)), entryBlock(group.entries, group.displayStyle, language)].filter(Boolean).join('\n'))
    .join('\n');
}

function languagesSection(section: LanguagesSection, language: Language): string {
  if (section.displayStyle === 'dots' || section.displayStyle === 'bars') {
    const rows = section.entries.map((entry) => {
      const r = resolveLanguageEntry(entry);
      return cmd(
        'cvlanguage',
        esc(entry.labelDe, entry.labelEn, language),
        r.cefr ?? '',
        r.cefr && !r.native ? String(cefrToLevel(r.cefr)) : '',
        String(LANGUAGE_LEVEL_MAX),
        r.native ? '1' : '0',
        esc(r.noteDe, r.noteEn, language),
      );
    });
    return [`\\begin{cvlanguages}{${section.displayStyle}}`, ...rows, '\\end{cvlanguages}'].join('\n');
  }
  // Other styles: fold the CEFR level / "native" into the note, e.g. "Deutsch (C2)".
  const entries = section.entries.map((entry) => {
    const r = resolveLanguageEntry(entry);
    const extra = (lang: Language, note?: string) =>
      [r.cefr, r.native ? nativeLabel(lang) : undefined, note].filter(Boolean).join(', ') || undefined;
    return { ...entry, noteDe: extra('de', r.noteDe), noteEn: extra('en', r.noteEn) };
  });
  return entryBlock(entries, section.displayStyle, language);
}

function textBlockSection(section: TextBlockSection, language: Language): string {
  // Newlines are kept, so blank lines stay paragraph breaks.
  return esc(section.bodyDe, section.bodyEn, language);
}

function sectionBody(section: CvSection, personalData: PersonalData, language: Language): string {
  switch (section.type) {
    case 'personalData':
      return personalDataSection(section, personalData, language);
    case 'skills':
    case 'customList':
      return groupsSection(section, language);
    case 'languages':
      return languagesSection(section, language);
    case 'experience':
      return experienceSection(section, language);
    case 'academics':
      return academicsSection(section, language);
    case 'certificates':
      return certificatesSection(section, language);
    case 'textBlock':
      return textBlockSection(section, language);
    default: {
      const _exhaustive: never = section;
      throw new Error(`Unhandled CvSection type: ${String((_exhaustive as CvSection).type)}`);
    }
  }
}

/** One CV section as interface commands. Exported for tests. */
export function renderSection(section: CvSection, personalData: PersonalData, language: Language): string {
  const title = esc(section.titleDe, section.titleEn, language);
  return [cmd('cvsection', title), sectionBody(section, personalData, language)].filter(Boolean).join('\n');
}

export interface BuildCvTexParams {
  manifest: LayoutManifest;
  profile: Profile;
  cv: CvDocument;
  language: Language;
  colors: ThemeColors;
  /** File name of the photo, already copied next to `main.tex`. */
  photoFileName?: string;
}

export function buildCvTex(params: BuildCvTexParams): string {
  const { manifest, profile, cv, language, colors, photoFileName } = params;
  const cvClass = manifest.documents.cv.class;
  const enabled = cv.sections.filter((s) => s.enabled);
  const render = (sections: CvSection[]) =>
    sections.map((s) => renderSection(s, profile.personalData, language)).join('\n\n');

  // One-column layouts get all sections in their editor order.
  const twoColumns = manifest.columns.length > 1;
  const sidebar = twoColumns ? enabled.filter((s) => s.column === 'sidebar') : [];
  const main = twoColumns ? enabled.filter((s) => s.column !== 'sidebar') : enabled;

  const personalSection = cv.sections.find((s) => s.type === 'personalData');
  const showPhoto =
    manifest.photo &&
    Boolean(photoFileName) &&
    !(personalSection?.type === 'personalData' && personalSection.showPhoto === false);

  return [
    `\\documentclass[${babelLanguage(language)}]{${cvClass}}`,
    '% Generated by Cartella (layout interface v1).',
    buildColorDefinitions(manifest, colors),
    labelDefinitions(language),
    cmd('cvname', texEscape(profile.personalData.firstName), texEscape(profile.personalData.lastName)),
    cmd('cvdocumenttitle', texEscape(pick('Lebenslauf', 'Curriculum Vitae', language))),
    showPhoto ? cmd('cvphoto', photoFileName as string) : '',
    '\\begin{document}',
    '\\begin{cvbody}',
    render(sidebar),
    '',
    '\\cvswitchcolumn',
    '',
    render(main),
    '\\end{cvbody}',
    '\\end{document}',
    '',
  ]
    .filter((line, i, all) => line !== '' || all[i - 1] !== '')
    .join('\n');
}

// ---------- Cover letter ----------

export interface BuildCoverLetterTexParams {
  manifest: LayoutManifest;
  profile: Profile;
  coverLetter: CoverLetter;
  language: Language;
  colors: ThemeColors;
}

/** Address lines joined with `\\`; empty lines are dropped. */
function addressLines(lines: (string | undefined)[]): string {
  return lines
    .filter((l): l is string => Boolean(l && l.trim()))
    .map((l) => texEscape(l))
    .join(' \\\\ ');
}

export function buildCoverLetterTex(params: BuildCoverLetterTexParams): string {
  const { manifest, profile, coverLetter, language, colors } = params;
  const letterClass = manifest.documents.coverLetter?.class;
  if (!letterClass) throw new Error(`Layout "${manifest.id}" has no cover letter`);
  const pd = profile.personalData;
  const contacts: string[] = [];
  if (pd.email) contacts.push(cmd('lettercontact', 'email', texEscape(pd.email)));
  if (pd.phone) contacts.push(cmd('lettercontact', 'phone', texEscape(pd.phone)));

  const trailer: string[] = [];
  if (coverLetter.enclosuresLine) trailer.push(cmd('letterenclosures', texEscape(coverLetter.enclosuresLine)));
  if (coverLetter.ps) trailer.push(cmd('letterps', texEscape(coverLetter.ps)));

  return [
    `\\documentclass[${babelLanguage(language)}]{${letterClass}}`,
    '% Generated by Cartella (layout interface v1).',
    buildColorDefinitions(manifest, colors),
    labelDefinitions(language),
    cmd('cvname', texEscape(pd.firstName), texEscape(pd.lastName)),
    cmd('cvdocumenttitle', texEscape(pick('Anschreiben', 'Cover Letter', language))),
    cmd('lettersender', addressLines([pd.addressLine1, [pd.postalCode, pd.city].filter(Boolean).join(' ')])),
    ...contacts,
    cmd(
      'letterrecipient',
      addressLines([
        coverLetter.recipientCompany,
        coverLetter.recipientDepartment,
        coverLetter.recipientStreet,
        [coverLetter.recipientPostalCode, coverLetter.recipientCity].filter(Boolean).join(' '),
        coverLetter.recipientCountry,
      ]),
    ),
    cmd('letterplace', texEscape(pd.city ?? '')),
    cmd('lettersubject', texEscape(coverLetter.subject)),
    '\\begin{document}',
    `\\begin{cvletter}{${texEscape(coverLetter.salutation)}}`,
    coverLetter.paragraphs.map((p) => texEscape(p)).join('\n\n'),
    cmd('letterclosing', texEscape(coverLetter.closing), joinEscaped([pd.firstName, pd.lastName], ' ')),
    ...trailer,
    '\\end{cvletter}',
    '\\end{document}',
    '',
  ].join('\n');
}
