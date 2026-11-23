import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, ReactNode } from 'react';
import type { CoverLetter, Language, PersonalData } from '@cartella/shared';
import { faAt, faPhone } from '@fortawesome/free-solid-svg-icons';
import type { IconDefinition } from '@fortawesome/free-solid-svg-icons';

// Live HTML approximation of the cover letter PDF (layout "Cartella
// Klassisch", backend/layouts/cartella-classic/cartella-classic-letter.cls):
// header band with the name, sender block on the right, recipient, place and
// date, subject, salutation, paragraphs, closing. Like the visual CV editor,
// it updates on every keystroke; the exact result comes from the
// "Real PDF preview" button, which renders through LaTeX.

/** A4 at 96 dpi. */
export const LETTER_WIDTH = 794;
export const LETTER_HEIGHT = 1123;
const CM = 37.8;

/** Parts of the letter that can be clicked to edit them. */
export type LetterPart = 'sender' | 'recipient' | 'subject' | 'body' | 'enclosures';

export interface CoverLetterPreviewProps {
  coverLetter: CoverLetter;
  personalData: PersonalData;
  language: Language;
  /** Makes the parts clickable (visual editor); omitted = plain preview. */
  onSelect?: (part: LetterPart) => void;
  selected?: LetterPart | null;
  /** Accessible names of the clickable parts and the placeholders shown for
   * empty optional parts (UI language, not the letter's language). */
  partLabels?: Record<LetterPart, string>;
  emptyHints?: { recipient: string; subject: string; enclosures: string };
}

function Icon({ icon }: { icon: IconDefinition }) {
  const [width, height, , , path] = icon.icon;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      style={{ height: '0.95em', width: `${width / height}em`, verticalAlign: '-0.12em', color: '#3d3d3d' }}
    >
      {(Array.isArray(path) ? path : [path]).map((d, i) => (
        <path key={i} d={d} fill="currentColor" />
      ))}
    </svg>
  );
}

function formatDate(date: Date, language: Language): string {
  return date.toLocaleDateString(language === 'en' ? 'en-US' : 'de-DE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function lines(values: (string | undefined)[]): string[] {
  return values.filter((v): v is string => Boolean(v && v.trim()));
}

/** Scales the fixed-size A4 page down to the width available to it. */
function useFitScale() {
  const ref = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const width = el.clientWidth;
      if (width > 0) setScale(Math.min(1, width / LETTER_WIDTH));
    };
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, scale };
}

const paper: CSSProperties = {
  width: LETTER_WIDTH,
  minHeight: LETTER_HEIGHT,
  background: '#fff',
  color: '#1a1a1a',
  boxShadow: '0 1px 3px rgba(0,0,0,.12), 0 12px 32px rgba(0,0,0,.16)',
  fontFamily: "Raleway, 'Helvetica Neue', Arial, sans-serif",
  fontSize: 13.3,
  lineHeight: 1.4,
  transformOrigin: '0 0',
  overflowWrap: 'anywhere',
};

export default function CoverLetterPreview({
  coverLetter,
  personalData,
  language,
  onSelect,
  selected = null,
  partLabels,
  emptyHints,
}: CoverLetterPreviewProps) {
  const { ref, scale } = useFitScale();
  const editable = Boolean(onSelect);

  function part(name: LetterPart, children: ReactNode, style?: CSSProperties) {
    if (!onSelect) return <div style={style}>{children}</div>;
    const select = () => onSelect(name);
    return (
      <div
        role="button"
        tabIndex={0}
        aria-label={partLabels?.[name]}
        aria-pressed={selected === name}
        data-letter-part={name}
        className={`letter-hit${selected === name ? ' selected' : ''}`}
        style={style}
        onClick={select}
        onKeyDown={(event: KeyboardEvent) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            select();
          }
        }}
      >
        {children}
      </div>
    );
  }
  const hint = (text: string | undefined) => (editable && text ? <span className="letter-hit-empty">{text}</span> : null);
  const fullName = lines([personalData.firstName, personalData.lastName]);
  const senderLines = lines([
    personalData.addressLine1,
    [personalData.postalCode, personalData.city].filter(Boolean).join(' '),
  ]);
  const recipientLines = lines([
    coverLetter.recipientCompany,
    coverLetter.recipientDepartment,
    coverLetter.recipientStreet,
    [coverLetter.recipientPostalCode, coverLetter.recipientCity].filter(Boolean).join(' '),
    coverLetter.recipientCountry,
  ]);
  const place = personalData.city?.trim();
  const date = formatDate(new Date(), language);

  return (
    <div ref={ref} data-testid="cover-letter-preview" style={{ width: '100%' }}>
      <div style={{ height: LETTER_HEIGHT * scale, width: LETTER_WIDTH * scale, margin: '0 auto' }}>
        <div className="cv-paper" style={{ ...paper, transform: `scale(${scale})` }}>
          <div style={{ height: 3.5 * CM, background: '#3d3d3d', color: '#fff', textAlign: 'center' }}>
            <div style={{ paddingTop: 38, fontSize: 33, fontWeight: 300 }}>
              {fullName[0] ?? ''} <strong style={{ fontWeight: 700 }}>{fullName.slice(1).join(' ')}</strong>
            </div>
            <div style={{ fontSize: 19, fontWeight: 300, marginTop: 4 }}>
              {language === 'en' ? 'Cover Letter' : 'Anschreiben'}
            </div>
          </div>

          <div style={{ padding: `${2 + 1.06 - 0.6}cm 2.5cm 2.5cm` }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              {part(
                'sender',
                <>
                <strong>{fullName.join(' ')}</strong>
                {senderLines.map((line) => (
                  <div key={line}>{line}</div>
                ))}
                {(personalData.email || personalData.phone) && <div style={{ height: '0.4em' }} />}
                {personalData.email && (
                  <div>
                    <Icon icon={faAt} /> {personalData.email}
                  </div>
                )}
                {personalData.phone && (
                  <div>
                    <Icon icon={faPhone} /> {personalData.phone}
                  </div>
                )}
                </>,
                { fontSize: 12, width: 'auto' },
              )}
            </div>

            <div data-testid="cover-letter-preview-recipient" style={{ marginTop: 1.66 * CM, minHeight: '1.4em', display: 'flex' }}>
              {part(
                'recipient',
                recipientLines.length > 0
                  ? recipientLines.map((line, i) => <div key={`${i}-${line}`}>{line}</div>)
                  : hint(emptyHints?.recipient),
                { width: 'auto', minWidth: '12em' },
              )}
            </div>

            <div style={{ marginTop: 1.04 * CM, textAlign: 'right' }}>{place ? `${place}, ${date}` : date}</div>

            {(coverLetter.subject.trim() || editable) &&
              part('subject', coverLetter.subject.trim() ? coverLetter.subject : hint(emptyHints?.subject), {
                marginTop: '1.2em',
                fontWeight: 700,
              })}

            {part(
              'body',
              <>
              {coverLetter.salutation && <p style={{ margin: '0 0 0.5em' }}>{coverLetter.salutation}</p>}
              {coverLetter.paragraphs.map((paragraph, i) =>
                paragraph.trim() ? (
                  <p key={i} style={{ margin: '0 0 0.5em', textAlign: 'justify', hyphens: 'auto' }} lang={language}>
                    {paragraph}
                  </p>
                ) : null,
              )}
              <p style={{ margin: '1.2em 0 0' }}>{coverLetter.closing}</p>
              <p style={{ margin: '1.5em 0 0' }}>{fullName.join(' ')}</p>
              </>,
              { marginTop: '0.9em' },
            )}

            {(coverLetter.enclosuresLine || coverLetter.ps || editable) &&
              part(
                'enclosures',
                coverLetter.enclosuresLine || coverLetter.ps ? (
                  <>
                    {coverLetter.enclosuresLine && (
                      <p style={{ margin: '0 0 0.5em', fontSize: 12, fontStyle: 'italic' }}>{coverLetter.enclosuresLine}</p>
                    )}
                    {coverLetter.ps && <p style={{ margin: 0, fontSize: 12, fontStyle: 'italic' }}>P.S. {coverLetter.ps}</p>}
                  </>
                ) : (
                  <span style={{ fontSize: 12 }}>{hint(emptyHints?.enclosures)}</span>
                ),
                { marginTop: '0.6em' },
              )}
          </div>
        </div>
      </div>
    </div>
  );
}
