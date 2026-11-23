import type { CSSProperties, ReactNode } from 'react';
import { faGithub, faLinkedin, faXing } from '@fortawesome/free-brands-svg-icons';
import { faAt, faPhone } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/free-brands-svg-icons';
import {
  cefrToLevel,
  displayDateRange,
  LANGUAGE_LEVEL_MAX,
  nativeLabel,
  resolveLanguageEntry,
  type CvSection,
  type EntryDisplayStyle,
  type EntryGroup,
  type EntryItem,
  type Language,
  type PersonalData,
} from '@cartella/shared';
import { t } from '../../i18n/index.js';

// HTML approximation of the built-in "Cartella Classic" layout
// (backend/layouts/cartella-classic) -- close enough to arrange and edit the
// CV visually, while "Real PDF preview" remains the ground truth for every
// layout. Mirrors the backend's language rule (`pick` in
// layouts/texDocument.ts): always the selected language's field, no
// fallback to the other one.

/** LaTeX turns `---`/`--` into em/en dashes (e.g. "09/2016--heute"); show
 * the same typography here. */
function typeset(text: string): string {
  return text.replace(/---/g, '—').replace(/--/g, '–');
}

function pick(de: string, en: string, language: Language): string;
function pick(de: string[], en: string[], language: Language): string[];
function pick(de: string | string[], en: string | string[], language: Language): string | string[] {
  const value = language === 'en' ? en : de;
  return Array.isArray(value) ? value.map(typeset) : typeset(value);
}

const DOT_FILLED = '#3a3a3a';
const DOT_EMPTY = 'rgba(0,0,0,0.18)';
const MUTED = 'rgba(0,0,0,0.62)';

function LevelDots({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <span aria-label={`Stufe ${level} von ${max}`} style={{ whiteSpace: 'nowrap', letterSpacing: '0.3em', fontSize: '0.95em' }}>
      {Array.from({ length: max }, (_, i) => i + 1).map((i) => (
        <span key={i} style={{ color: i <= level ? DOT_FILLED : DOT_EMPTY }}>
          ●
        </span>
      ))}
    </span>
  );
}

function LevelBar({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <span
      aria-label={`Stufe ${level} von ${max}`}
      style={{
        display: 'inline-block',
        width: '5.5em',
        height: '0.45em',
        background: 'rgba(0,0,0,0.12)',
        verticalAlign: 'middle',
      }}
    >
      <span style={{ display: 'block', width: `${(level / max) * 100}%`, height: '100%', background: '#5a8f5a' }} />
    </span>
  );
}

function Level({ style, level }: { style: EntryDisplayStyle; level?: number }) {
  if (!level) return null;
  return style === 'bars' ? <LevelBar level={level} /> : <LevelDots level={level} />;
}

function labelWithNote(entry: EntryItem, language: Language): string {
  const label = pick(entry.labelDe, entry.labelEn, language);
  const note = pick(entry.noteDe ?? '', entry.noteEn ?? '', language);
  return note ? `${label} (${note})` : label;
}

function Entries({ entries, displayStyle, language }: { entries: EntryItem[]; displayStyle: EntryDisplayStyle; language: Language }) {
  if (entries.length === 0) return null;
  switch (displayStyle) {
    case 'dots':
    case 'bars':
      return (
        <table style={{ borderCollapse: 'collapse', fontSize: '0.85em' }}>
          <tbody>
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td style={{ fontWeight: 700, paddingRight: '0.8em' }}>{pick(entry.labelDe, entry.labelEn, language)}</td>
                <td>
                  <Level style={displayStyle} level={entry.level} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'tags':
      return (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.3em' }}>
          {entries.map((entry) => (
            <span
              key={entry.id}
              style={{ border: '1px solid #222', borderRadius: '0.35em', padding: '0.05em 0.5em', fontSize: '0.85em' }}
            >
              {labelWithNote(entry, language)}
            </span>
          ))}
        </div>
      );
    case 'text':
      return <div style={{ fontSize: '0.85em' }}>{entries.map((e) => labelWithNote(e, language)).join(' · ')}</div>;
    case 'bullets':
      return (
        <ul style={{ margin: 0, paddingLeft: '1.1em', fontSize: '0.9em' }}>
          {entries.map((entry) => (
            <li key={entry.id}>{labelWithNote(entry, language)}</li>
          ))}
        </ul>
      );
    default: {
      const exhaustive: never = displayStyle;
      return exhaustive;
    }
  }
}

function Groups({ groups, language }: { groups: EntryGroup[]; language: Language }) {
  return (
    <>
      {groups.map((group) => (
        <div key={group.id} style={{ marginBottom: '0.6em' }}>
          <div style={{ fontVariant: 'small-caps', fontWeight: 700, fontSize: '0.85em', marginBottom: '0.15em' }}>
            {pick(group.titleDe, group.titleEn, language)}
          </div>
          <Entries entries={group.entries} displayStyle={group.displayStyle} language={language} />
        </div>
      ))}
    </>
  );
}

/** Date column | vertical rule | content -- the timeline table shared by
 * experience, academics and certificates. */
function TimelineRow({ date, children, rule = true }: { date: string; children: ReactNode; rule?: boolean }) {
  return (
    <tr>
      <td style={{ textAlign: 'right', verticalAlign: 'top', paddingRight: '0.6em', whiteSpace: 'nowrap' }}>{date}</td>
      <td style={{ verticalAlign: 'top', paddingLeft: '0.6em', borderLeft: rule ? '1px solid #333' : undefined }}>
        {children}
      </td>
    </tr>
  );
}

const timelineTable: CSSProperties = { borderCollapse: 'collapse', width: '100%', fontSize: '0.88em' };

function Placeholder({ children }: { children: ReactNode }) {
  return <p style={{ color: MUTED, fontStyle: 'italic', margin: 0, fontSize: '0.85em' }}>{children}</p>;
}

export interface CvSectionPreviewProps {
  section: CvSection;
  personalData: PersonalData;
  language: Language;
}

export default function CvSectionPreview({ section, personalData, language }: CvSectionPreviewProps) {
  const title = pick(section.titleDe, section.titleEn, language);
  return (
    <div>
      <h3
        style={{
          fontVariant: 'small-caps',
          fontWeight: 400,
          fontSize: '1.45em',
          margin: '0 0 0.35em',
          paddingBottom: '0.1em',
          borderBottom: '1px solid #444',
          letterSpacing: '0.02em',
        }}
      >
        {title || <span style={{ color: MUTED }}>{t('preview.untitled')}</span>}
      </h3>
      <SectionBody section={section} personalData={personalData} language={language} />
    </div>
  );
}

/** Renders a FontAwesome icon definition as inline SVG, so the preview needs
 * no icon font or extra runtime and works offline in the desktop app. */
function FaIcon({ icon, label }: { icon: IconDefinition; label: string }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg
      role="img"
      aria-label={label}
      data-icon={icon.iconName}
      viewBox={`0 0 ${width} ${height}`}
      style={{ height: '1em', width: `${width / height}em`, verticalAlign: '-0.125em' }}
    >
      {(Array.isArray(path) ? path : [path]).map((d, i) => (
        <path key={i} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

function SectionBody({ section, personalData, language }: CvSectionPreviewProps) {
  switch (section.type) {
    case 'personalData': {
      const location = [[personalData.postalCode, personalData.city].filter(Boolean).join(' '), personalData.country]
        .filter(Boolean)
        .join(', ');
      // Same FontAwesome glyphs as the PDF (\faAt, \faPhone, \faLinkedin, \faXing, \faGithub).
      const contact: Array<[string, IconDefinition, string | undefined, boolean]> = [
        ['email', faAt, personalData.email, section.showEmail],
        ['phone', faPhone, personalData.phone, section.showPhone],
        ['linkedin', faLinkedin, personalData.linkedin, section.showLinkedin],
        ['xing', faXing, personalData.xing, section.showXing],
        ['github', faGithub, personalData.github, section.showGithub],
      ];
      return (
        <table style={{ borderCollapse: 'collapse', fontSize: '0.9em' }}>
          <tbody>
            <tr>
              <td style={{ fontWeight: 700, paddingRight: '0.6em' }}>Name</td>
              <td>{[personalData.firstName, personalData.lastName].filter(Boolean).join(' ')}</td>
            </tr>
            {section.showLocation && location && (
              <tr>
                <td style={{ fontWeight: 700, paddingRight: '0.6em' }}>{pick('Ort', 'Location', language)}</td>
                <td>{location}</td>
              </tr>
            )}
            <tr>
              <td colSpan={2} style={{ height: '0.7em' }} />
            </tr>
            {contact
              .filter(([, , value, shown]) => shown && value)
              .map(([key, icon, value]) => (
                <tr key={key}>
                  <td style={{ paddingRight: '0.6em', verticalAlign: 'middle' }}>
                    <FaIcon icon={icon} label={key} />
                  </td>
                  <td style={{ wordBreak: 'break-word' }}>{value}</td>
                </tr>
              ))}
          </tbody>
        </table>
      );
    }

    case 'skills':
    case 'customList':
      return section.groups.length > 0 ? (
        <Groups groups={section.groups} language={language} />
      ) : (
        <Placeholder>{t('preview.noGroups')}</Placeholder>
      );

    case 'languages':
      if (section.entries.length === 0) return <Placeholder>{t('preview.noLanguages')}</Placeholder>;
      if (section.displayStyle === 'dots' || section.displayStyle === 'bars') {
        const Indicator = section.displayStyle === 'bars' ? LevelBar : LevelDots;
        // Name | CEFR | 4-step pictogram or "Muttersprache" (see backend languages.ts).
        return (
          <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.9em' }}>
            <tbody>
              {section.entries.map((entry) => {
                const resolved = resolveLanguageEntry(entry);
                const note = pick(resolved.noteDe ?? '', resolved.noteEn ?? '', language);
                return (
                  <tr key={entry.id}>
                    <td style={{ fontWeight: 700, paddingRight: '0.3em', whiteSpace: 'nowrap' }}>
                      {pick(entry.labelDe, entry.labelEn, language)}
                    </td>
                    <td style={{ borderLeft: '1px solid #333', paddingLeft: '0.3em', paddingRight: '0.6em', whiteSpace: 'nowrap' }}>
                      {resolved.cefr}
                    </td>
                    <td style={{ width: '100%' }}>
                      {resolved.native ? (
                        nativeLabel(language)
                      ) : resolved.cefr ? (
                        <Indicator level={cefrToLevel(resolved.cefr)} max={LANGUAGE_LEVEL_MAX} />
                      ) : null}
                      {note && <> {note}</>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        );
      }
      return (
        <Entries
          entries={section.entries.map((entry) => {
            const r = resolveLanguageEntry(entry);
            const join = (lang: Language, extra?: string) =>
              [r.cefr, r.native ? nativeLabel(lang) : undefined, extra].filter(Boolean).join(', ') || undefined;
            return { ...entry, noteDe: join('de', r.noteDe), noteEn: join('en', r.noteEn) };
          })}
          displayStyle={section.displayStyle}
          language={language}
        />
      );

    case 'experience':
      if (section.entries.length === 0) return <Placeholder>{t('preview.noExperience')}</Placeholder>;
      return (
        <table style={timelineTable}>
          <tbody>
            {section.entries.flatMap((entry) => [
              <TimelineRow key={entry.id} date={typeset(displayDateRange(entry.employerDateRange, entry.employerPeriod, language))}>
                <strong>{typeset(entry.employer)}</strong>
              </TimelineRow>,
              ...entry.positions.map((position) => {
                const subtitle = pick(position.subtitleDe ?? '', position.subtitleEn ?? '', language);
                const bullets = pick(position.bulletsDe, position.bulletsEn, language);
                return (
                  <TimelineRow key={position.id} date={typeset(displayDateRange(position.dateRange, position.period, language))}>
                    <span style={{ fontVariant: 'small-caps' }}>{pick(position.roleDe, position.roleEn, language)}</span>
                    {subtitle && <> · {subtitle}</>}
                    {bullets.length > 0 && (
                      <ul style={{ margin: '0.1em 0 0.4em', paddingLeft: '1em', color: MUTED, fontSize: '0.9em' }}>
                        {bullets.map((bullet, i) => (
                          <li key={i}>{bullet}</li>
                        ))}
                      </ul>
                    )}
                  </TimelineRow>
                );
              }),
            ])}
          </tbody>
        </table>
      );

    case 'academics':
      if (section.degrees.length === 0) return <Placeholder>{t('preview.noDegrees')}</Placeholder>;
      return (
        <table style={timelineTable}>
          <tbody>
            {section.degrees.map((degree) => {
              const field = pick(degree.fieldDe ?? '', degree.fieldEn ?? '', language);
              const thesis = pick(degree.thesisDe ?? '', degree.thesisEn ?? '', language);
              return (
                <TimelineRow key={degree.id} date={typeset(displayDateRange(degree.dateRange, degree.period, language))}>
                  <strong>{pick(degree.institutionDe, degree.institutionEn, language)}</strong>
                  <br />
                  <span style={{ fontVariant: 'small-caps' }}>{pick(degree.degreeDe, degree.degreeEn, language)}</span>
                  {degree.grade && <> · {degree.grade}</>}
                  {field && (
                    <>
                      <br />
                      {field}
                    </>
                  )}
                  {thesis && (
                    <div style={{ color: MUTED, fontSize: '0.88em', marginBottom: '0.3em' }}>
                      {pick('Abschlussarbeit', 'Thesis', language)}: <em>{thesis}</em>
                    </div>
                  )}
                </TimelineRow>
              );
            })}
          </tbody>
        </table>
      );

    case 'certificates':
      if (section.entries.length === 0) return <Placeholder>{t('preview.noEntries')}</Placeholder>;
      return (
        <table style={timelineTable}>
          <tbody>
            {section.entries.map((entry) => {
              const note = pick(entry.noteDe ?? '', entry.noteEn ?? '', language);
              return (
                <TimelineRow key={entry.id} date={typeset(entry.date)} rule={false}>
                  {pick(entry.titleDe, entry.titleEn, language)}
                  {note && <> — {note}</>}
                </TimelineRow>
              );
            })}
          </tbody>
        </table>
      );

    case 'textBlock': {
      const body = pick(section.bodyDe, section.bodyEn, language);
      return body ? (
        <p style={{ margin: 0, textAlign: 'justify', whiteSpace: 'pre-line', fontSize: '0.92em', hyphens: 'auto' }}>{body}</p>
      ) : (
        <Placeholder>{t('preview.noText')}</Placeholder>
      );
    }

    default: {
      const exhaustive: never = section;
      return exhaustive;
    }
  }
}
