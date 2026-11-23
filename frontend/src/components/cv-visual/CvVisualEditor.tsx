import { useEffect, useRef, useState } from 'react';
import type { DragEvent } from 'react';
import type { CvSection, Language, PersonalData } from '@cartella/shared';
import CvSectionEditor from '../cv-editor/CvSectionEditor.js';
import AddSectionMenu from '../cv-editor/AddSectionMenu.js';
import { moveSection, replaceSection } from '../../state/cvSectionOrder.js';
import CvSectionPreview from './CvSectionPreview.js';
import PersonalDataPanel from './PersonalDataPanel.js';
import { useT, type MessageKey } from '../../i18n/index.js';

const PANEL_GAP = 16;

/** Where the panel sticks: below the app's sticky top navigation. */
function stickyTop(): number {
  const nav = document.querySelector('.app-nav')?.getBoundingClientRect().height ?? 0;
  return nav + PANEL_GAP;
}

/** Keeps the side panel inside the visible window: its height is whatever
 * is left between its current top edge (below the app header before the page
 * is scrolled, `PANEL_GAP` once it sticks) and the page's sticky save bar,
 * so a long editor scrolls inside the panel instead of pushing the page down
 * and the CV preview out of view. */
function useFitToViewport() {
  const ref = useRef<HTMLElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();

  useEffect(() => {
    const update = () => {
      const el = ref.current;
      if (!el) return;
      const top = Math.max(el.getBoundingClientRect().top, stickyTop());
      // The page's sticky save bar covers the bottom of the window.
      const saveBar = document.querySelector('[data-sticky-savebar]')?.getBoundingClientRect().height ?? 0;
      setMaxHeight(Math.max(window.innerHeight - saveBar - top - PANEL_GAP, 240));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return { ref, maxHeight };
}

const A4_HEIGHT = 1123; // px at 96 dpi

/** Number of A4 pages the preview's content currently spans. */
function usePageCount() {
  const ref = useRef<HTMLDivElement>(null);
  const [pages, setPages] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setPages(Math.max(1, Math.ceil((el.scrollHeight - 2) / A4_HEIGHT)));
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, pages };
}

// Visual CV editor: the CV rendered roughly the way the PDF will look (dark
// header, grey sidebar, main column), where every section can be edited in
// place (✎ opens its editor in the side panel, changes show up live),
// dragged within/between the two columns, hidden or removed. Like the form
// board (`CvSectionsBoard`), it only ever hands a complete new section array
// to `onSectionsChange` -- persisting stays the caller's explicit
// "Save". Personal data/photo are the exception: they belong to the
// profile and are saved from their own panel (see `PersonalDataPanel`).

const DND_MIME = 'application/x-cartella-cv-section';
const COLUMN_LABELS: Record<'sidebar' | 'main', MessageKey> = { sidebar: 'section.column.sidebar', main: 'section.column.main' };

type Selection = { kind: 'section'; id: string } | { kind: 'personalData' } | null;
type DropTarget = { column: 'sidebar' | 'main'; beforeId: string | null } | null;

export interface CvVisualEditorProps {
  profileId: string;
  sections: CvSection[];
  onSectionsChange: (sections: CvSection[]) => void;
  personalData: PersonalData;
  language: Language;
  /** URL of the profile photo, or `null` when none is uploaded. */
  photoSrc: string | null;
  onPhotoChanged: () => void;
}

// Hover/focus affordances need real CSS (inline styles can't express
// `:hover`), scoped via the `cvv-` class prefix.
const STYLES = `
.cvv-section { position: relative; border-radius: 4px; outline: 2px solid transparent; outline-offset: 4px;
  cursor: pointer; transition: outline-color .12s; margin-bottom: 1.4em; }
.cvv-section:hover, .cvv-section:focus-within { outline-color: color-mix(in oklab, var(--accent) 45%, transparent); }
.cvv-section.cvv-selected { outline-color: var(--accent); }
.cvv-section.cvv-hidden > .cvv-content { opacity: .38; }
.cvv-toolbar { position: absolute; top: -0.9em; right: -0.4em; display: flex; gap: 2px; opacity: 0;
  transition: opacity .12s; z-index: 2; }
.cvv-section:hover .cvv-toolbar, .cvv-section:focus-within .cvv-toolbar, .cvv-section.cvv-selected .cvv-toolbar { opacity: 1; }
.cvv-toolbar { background: var(--surface); border: 1px solid var(--line); border-radius: 999px; padding: 2px;
  box-shadow: 0 2px 8px rgba(0,0,0,.15); }
.cvv-toolbar button, .cvv-handle { font: 13px/1 system-ui, sans-serif; background: transparent; color: var(--text);
  border: 0; border-radius: 999px; padding: 5px 7px; min-height: 0; cursor: pointer; display: inline-flex; }
.cvv-toolbar button:hover, .cvv-handle:hover { background: var(--accent-soft); color: var(--accent-text); }
.cvv-handle { cursor: grab; user-select: none; }
.cvv-edit-pin { position: absolute; top: 0; right: 0; font-size: 12px; color: var(--accent); opacity: .55; }
.cvv-section:hover .cvv-edit-pin, .cvv-section.cvv-selected .cvv-edit-pin { opacity: 0; }
.cvv-badge { font: 11px system-ui, sans-serif; background: #fde68a; color: #78350f; border-radius: 3px;
  padding: 1px 5px; position: absolute; top: 0.2em; left: 0; }
.cvv-drop-line { height: 3px; background: var(--accent); border-radius: 2px; margin: -0.8em 0 0.6em; }
.cvv-header-edit { position: absolute; top: 10px; right: 12px; font: 600 12px var(--font); background: rgba(255,255,255,.94);
  border: 0; border-radius: 999px; padding: 6px 12px; cursor: pointer; color: #16242c; box-shadow: 0 1px 4px rgba(0,0,0,.25); }
.cvv-header-edit:hover { background: #fff; color: var(--user-accent); }
.cvv-column-empty { border: 1px dashed rgba(0,0,0,.3); border-radius: 4px; padding: 1em; color: rgba(0,0,0,.5);
  font: 13px system-ui, sans-serif; text-align: center; }
`;

export default function CvVisualEditor({
  profileId,
  sections,
  onSectionsChange,
  personalData,
  language,
  photoSrc,
  onPhotoChanged,
}: CvVisualEditorProps) {
  const { t } = useT();
  const [selection, setSelection] = useState<Selection>(null);
  const [dropTarget, setDropTarget] = useState<DropTarget>(null);
  const panel = useFitToViewport();
  const pageCount = usePageCount();

  const selectedSection =
    selection?.kind === 'section' ? sections.find((section) => section.id === selection.id) ?? null : null;

  function updateSection(id: string, updated: CvSection) {
    onSectionsChange(replaceSection(sections, id, updated));
  }

  function removeSection(section: CvSection) {
    const name = section.titleDe || section.titleEn || t('visual.thisSection');
    if (!window.confirm(t('visual.confirmRemove', { name }))) return;
    onSectionsChange(sections.filter((s) => s.id !== section.id));
    if (selection?.kind === 'section' && selection.id === section.id) setSelection(null);
  }

  function handleDragOver(column: 'sidebar' | 'main', beforeId: string | null) {
    return (event: DragEvent<HTMLElement>) => {
      if (!event.dataTransfer.types.includes(DND_MIME)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
      if (dropTarget?.column !== column || dropTarget.beforeId !== beforeId) setDropTarget({ column, beforeId });
    };
  }

  function handleDrop(column: 'sidebar' | 'main', beforeId: string | null) {
    return (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      setDropTarget(null);
      const sourceId = event.dataTransfer.getData(DND_MIME);
      if (!sourceId) return;
      const next = moveSection(sections, sourceId, column, beforeId);
      if (next !== sections) onSectionsChange(next);
    };
  }

  function renderSection(section: CvSection, column: 'sidebar' | 'main') {
    const name = section.titleDe || section.titleEn || t('board.sectionFallback');
    const isSelected = selection?.kind === 'section' && selection.id === section.id;
    const classes = ['cvv-section', isSelected ? 'cvv-selected' : '', section.enabled ? '' : 'cvv-hidden'].join(' ');
    return (
      <div key={section.id}>
        {dropTarget?.column === column && dropTarget.beforeId === section.id && <div className="cvv-drop-line" />}
        <div
          className={classes}
          data-testid={`cvv-section-${section.id}`}
          onClick={() => setSelection({ kind: 'section', id: section.id })}
          onDragOver={handleDragOver(column, section.id)}
          onDrop={handleDrop(column, section.id)}
        >
          <div className="cvv-toolbar" onClick={(e) => e.stopPropagation()}>
            <span
              className="cvv-handle"
              draggable
              role="button"
              aria-label={t('common.moveItem', { name })}
              title={t('board.dragTitle')}
              onDragStart={(event) => {
                event.dataTransfer.setData(DND_MIME, section.id);
                event.dataTransfer.effectAllowed = 'move';
              }}
              onDragEnd={() => setDropTarget(null)}
            >
              ⠿
            </span>
            <button
              type="button"
              aria-label={t('visual.editItem', { name })}
              title={t('common.edit')}
              onClick={() => setSelection({ kind: 'section', id: section.id })}
            >
              ✎
            </button>
            <button
              type="button"
              aria-label={section.enabled ? t('visual.hideItem', { name }) : t('visual.showItem', { name })}
              title={section.enabled ? t('visual.hideInPdf') : t('visual.showInPdf')}
              onClick={() => updateSection(section.id, { ...section, enabled: !section.enabled })}
            >
              {section.enabled ? '◉' : '○'}
            </button>
            <button type="button" aria-label={t('visual.removeItem', { name })} title={t('common.remove')} onClick={() => removeSection(section)}>
              🗑
            </button>
          </div>
          <span className="cvv-edit-pin" aria-hidden="true">
            ✎
          </span>
          {!section.enabled && <span className="cvv-badge">{t('visual.hidden')}</span>}
          <div className="cvv-content">
            <CvSectionPreview section={section} personalData={personalData} language={language} />
          </div>
        </div>
      </div>
    );
  }

  function renderColumn(column: 'sidebar' | 'main') {
    const columnSections = sections.filter((section) => section.column === column);
    return (
      <div
        data-testid={`cvv-column-${column}`}
        aria-label={t(COLUMN_LABELS[column])}
        onDragOver={handleDragOver(column, null)}
        onDrop={handleDrop(column, null)}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTarget(null);
        }}
        style={{ minHeight: '20em', paddingBottom: '3em' }}
      >
        {columnSections.map((section) => renderSection(section, column))}
        {dropTarget?.column === column && dropTarget.beforeId === null && <div className="cvv-drop-line" style={{ margin: 0 }} />}
        {columnSections.length === 0 && <div className="cvv-column-empty">{t('visual.dropHere')}</div>}
      </div>
    );
  }

  const fullName = [personalData.firstName, personalData.lastName].filter(Boolean);
  // Same rule as the PDF: no photo (none uploaded or hidden via "Foto
  // anzeigen") means no circle and no room reserved for it.
  const personalSection = sections.find((s) => s.type === 'personalData');
  const photoHidden = personalSection?.type === 'personalData' && personalSection.showPhoto === false;
  const showPhoto = photoSrc !== null && !photoHidden;

  return (
    <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'flex-start', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
      <style>{STYLES}</style>

      <div className="cv-canvas">
        {/* A4 at 96 dpi: 794 x 1123 px. */}
        <div
          ref={pageCount.ref}
          data-testid="cvv-page"
          className="cv-paper"
          style={{
            width: 794,
            minHeight: 1123,
            background: '#fff',
            color: '#1a1a1a',
            boxShadow: '0 1px 3px rgba(0,0,0,.12), 0 12px 32px rgba(0,0,0,.16)',
            fontFamily: "Raleway, 'Helvetica Neue', Arial, sans-serif",
            fontSize: 13,
            lineHeight: 1.35,
            position: 'relative',
          }}
        >
          <div style={{ position: 'relative', height: 132, background: '#3d3d3d', color: '#fff', textAlign: 'center' }}>
            <div style={{ paddingTop: 38, fontSize: 34, fontWeight: 300 }}>
              {fullName[0] ?? ''} <strong style={{ fontWeight: 700 }}>{fullName.slice(1).join(' ')}</strong>
            </div>
            <div style={{ fontSize: 19, fontWeight: 300, marginTop: 4 }}>
              {language === 'en' ? 'Curriculum Vitae' : 'Lebenslauf'}
            </div>
            {!showPhoto && (
              <button
                type="button"
                className="cvv-header-edit"
                style={{ left: 12, right: 'auto', top: 'auto', bottom: 10 }}
                onClick={() =>
                  photoHidden && photoSrc !== null && personalSection
                    ? updateSection(personalSection.id, { ...personalSection, showPhoto: true })
                    : setSelection({ kind: 'personalData' })
                }
              >
                {photoHidden && photoSrc !== null ? `◉ ${t('visual.showPhoto')}` : `+ ${t('visual.addPhoto')}`}
              </button>
            )}
            <button type="button" className="cvv-header-edit" onClick={() => setSelection({ kind: 'personalData' })}>
              ✎ {t('visual.personalDataPhoto')}
            </button>
          </div>

          {/* Approximate page breaks: HTML text flows a little differently
              than LaTeX, so the PDF may break a few lines earlier or later. */}
          {Array.from({ length: pageCount.pages - 1 }, (_, i) => (
            <div
              key={i}
              aria-hidden
              data-testid="cvv-page-break"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: A4_HEIGHT * (i + 1),
                borderTop: '2px dashed #9ca3af',
                zIndex: 2,
                pointerEvents: 'none',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  right: 6,
                  top: 2,
                  font: '11px system-ui, sans-serif',
                  color: '#6b7280',
                  background: 'rgba(255,255,255,.9)',
                  padding: '0 4px',
                }}
              >
                {t('visual.approxPage', { page: i + 2 })}
              </span>
            </div>
          ))}

          <div style={{ display: 'grid', gridTemplateColumns: '31% 1fr', minHeight: A4_HEIGHT - 132 }}>
            {/* Like the PDF: the grey sidebar fills page 1 and only continues
                as far as its own content does. */}
            <div
              style={{
                background: '#e6e6e6',
                padding: showPhoto ? '0 24px 24px 30px' : '24px 24px 24px 30px',
                position: 'relative',
                alignSelf: 'start',
                minHeight: A4_HEIGHT - 132,
                boxSizing: 'border-box',
              }}
            >
              {showPhoto && (
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={t('visual.changePhoto')}
                  title={t('visual.changePhoto')}
                  onClick={() => setSelection({ kind: 'personalData' })}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setSelection({ kind: 'personalData' });
                  }}
                  style={{
                    width: 150,
                    height: 150,
                    borderRadius: '50%',
                    margin: '-70px auto 20px',
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: '#ccc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    font: '13px system-ui, sans-serif',
                    color: '#555',
                    position: 'relative',
                  }}
                >
                  {photoSrc ? (
                    <img src={photoSrc} alt={t('visual.profilePhoto')} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    `+ ${t('visual.addPhoto')}`
                  )}
                </div>
              )}
              {renderColumn('sidebar')}
            </div>
            <div style={{ padding: '24px 30px 24px 26px' }}>{renderColumn('main')}</div>
          </div>
        </div>
      </div>

      <aside
        ref={panel.ref}
        className="cv-panel"
        style={{
          flex: '1 1 24rem',
          minWidth: '20rem',
          maxWidth: '40rem',
          position: 'sticky',
          top: 'calc(var(--nav-h, 57px) + 16px)',
          maxHeight: panel.maxHeight ?? `calc(100vh - ${2 * PANEL_GAP}px)`,
          overflowY: 'auto',
        }}
      >
        {selection?.kind === 'personalData' && (
          <>
            <PanelHeader eyebrow={t('visual.profile')} title={t('visual.personalDataPhoto')} onClose={() => setSelection(null)} />
            <PersonalDataPanel
              profileId={profileId}
              personalData={personalData}
              hasPhoto={photoSrc !== null}
              onPhotoChanged={onPhotoChanged}
              showPhoto={!photoHidden}
              onShowPhotoChange={
                personalSection
                  ? (show) => updateSection(personalSection.id, { ...personalSection, showPhoto: show })
                  : undefined
              }
            />
          </>
        )}

        {selectedSection && (
          <>
            <PanelHeader
              eyebrow={t('visual.editSection')}
              srPrefix={t('visual.editPrefix')}
              title={selectedSection.titleDe || selectedSection.titleEn || t('board.sectionFallback')}
              onClose={() => setSelection(null)}
            />
            {selectedSection.type === 'personalData' && (
              <p>
                <button type="button" onClick={() => setSelection({ kind: 'personalData' })}>
                  {t('visual.editPersonal')}
                </button>
              </p>
            )}
            <CvSectionEditor
              profileId={profileId}
              section={selectedSection}
              onChange={(updated) => updateSection(selectedSection.id, updated)}
              onRemove={() => removeSection(selectedSection)}
            />
          </>
        )}

        {!selection || (selection.kind === 'section' && !selectedSection) ? (
          <>
            <div className="cv-panel-header">
              <div>
                <div className="eyebrow">{t('visual.editorEyebrow')}</div>
                <h3>{t('visual.howTo')}</h3>
              </div>
            </div>
            <ul style={{ paddingLeft: '1.2rem', lineHeight: 1.65, color: 'var(--muted)', marginTop: 0 }}>
              <li>{t('visual.help1')}</li>
              <li>{t('visual.help2')}</li>
              <li>{t('visual.help3')}</li>
              <li>{t('visual.help4')}</li>
              <li>{t('visual.help5')}</li>
            </ul>
            <AddSectionMenu
              onAdd={(section) => {
                onSectionsChange([...sections, section]);
                setSelection({ kind: 'section', id: section.id });
              }}
            />
          </>
        ) : null}
      </aside>
    </div>
  );
}

function PanelHeader({
  eyebrow,
  title,
  srPrefix = '',
  onClose,
}: {
  eyebrow: string;
  title: string;
  /** Read out before the title, e.g. "Editing: ". */
  srPrefix?: string;
  onClose: () => void;
}) {
  const { t } = useT();
  return (
    <div className="cv-panel-header">
      <div>
        <div className="eyebrow">{eyebrow}</div>
        <h3>
          {srPrefix && <span className="sr-only">{srPrefix}</span>}
          {title}
        </h3>
      </div>
      <button type="button" onClick={onClose}>
        {t('common.done')}
      </button>
    </div>
  );
}
