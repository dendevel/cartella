import type { DragEvent } from 'react';
import type { CvSection } from '@cartella/shared';
import CvSectionEditor from './CvSectionEditor.js';
import AddSectionMenu from './AddSectionMenu.js';
import { moveSection, replaceSection } from '../../state/cvSectionOrder.js';
import { useT, type MessageKey } from '../../i18n/index.js';

// B3: renders `doc.sections` split across two visible columns ("Sidebar" /
// "Main column") that mirror the two `paracol` columns `buildCvTex.ts`
// actually renders into, and lets sections be dragged between/within them.
//
// The single `CvSection[]` array remains the one source of truth (as it
// already was for B1/B2) -- the two-column layout here is purely a UI split
// via `.filter(section => section.column === ...)`. Only the *relative*
// order of same-column sections matters for rendering (buildCvTex filters by
// column, then keeps each column's slice in array order), so reordering
// never needs to keep the two column groups contiguous in the array; it just
// needs to preserve/change relative order within a column, which the
// move algorithm (`state/cvSectionOrder.ts`, shared with the visual editor)
// does by inserting the dragged section immediately before its drop target
// in the full array.
//
// Uses native HTML5 drag-and-drop (no npm package), following the same
// pattern established by `DocumentsOverviewPage.tsx` (F2): a custom
// `dataTransfer` MIME type carries a small JSON payload for the one dragged
// section id.

const DND_MIME = 'application/x-cartella-cv-section';

function readDraggedSectionId(event: DragEvent<HTMLElement>): string | null {
  const raw = event.dataTransfer.getData(DND_MIME);
  return raw || null;
}

export interface CvSectionsBoardProps {
  /** Owning profile's id -- threaded through to `CvSectionEditor` (only
   * `CertificatesSectionEditor` actually needs it, see there). */
  profileId: string;
  sections: CvSection[];
  /** Replaces the whole section array -- reorder, column change, edit,
   * remove and add (via `AddSectionMenu`) all go through this single
   * callback. Purely local state on the caller's side; nothing here ever
   * talks to the backend (no autosave, consistent with the rest of the
   * app -- persisting happens via the caller's own explicit "Save"). */
  onSectionsChange: (sections: CvSection[]) => void;
}

const COLUMN_LABELS: Record<'sidebar' | 'main', MessageKey> = {
  sidebar: 'section.column.sidebar',
  main: 'section.column.main',
};

export default function CvSectionsBoard({ profileId, sections, onSectionsChange }: CvSectionsBoardProps) {
  const { t } = useT();
  function updateSection(id: string, updated: CvSection) {
    // A column change via SectionCard's own "Column" dropdown lands last in
    // the target column, same as a drop on empty column space (see
    // `replaceSection`), so dropdown and drag-and-drop never disagree.
    onSectionsChange(replaceSection(sections, id, updated));
  }

  function removeSection(id: string) {
    onSectionsChange(sections.filter((section) => section.id !== id));
  }

  function addSection(section: CvSection) {
    onSectionsChange([...sections, section]);
  }

  function handleDragStart(sectionId: string) {
    return (event: DragEvent<HTMLElement>) => {
      event.dataTransfer.setData(DND_MIME, sectionId);
      event.dataTransfer.effectAllowed = 'move';
    };
  }

  function handleDropOnColumn(column: 'sidebar' | 'main', targetSectionId: string | null) {
    return (event: DragEvent<HTMLElement>) => {
      event.preventDefault();
      event.stopPropagation();
      const sourceId = readDraggedSectionId(event);
      if (!sourceId) return;
      const next = moveSection(sections, sourceId, column, targetSectionId);
      if (next !== sections) onSectionsChange(next);
    };
  }

  function renderColumn(column: 'sidebar' | 'main') {
    const columnSections = sections.filter((section) => section.column === column);
    return (
      <div
        key={column}
        data-testid={`cv-column-${column}`}
        style={{ flex: 1, minWidth: '20rem' }}
        onDragOver={(event) => event.preventDefault()}
        onDrop={handleDropOnColumn(column, null)}
      >
        <h3>{t(COLUMN_LABELS[column])}</h3>
        {columnSections.length === 0 && (
          <p style={{ color: 'var(--muted)', border: '1px dashed var(--line)', borderRadius: 6, padding: '1rem' }}>
            {t('board.dropHere')}
          </p>
        )}
        {columnSections.map((section) => (
          <div
            key={section.id}
            data-testid={`cv-section-${section.id}`}
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDropOnColumn(column, section.id)}
          >
            {/* Only this handle is draggable, not the whole card -- the card
                itself contains text inputs/textareas, and making the whole
                thing draggable can fight with the browser's native
                text-selection drag inside those fields. Dragging the handle
                still carries the section's id, and drop zones stay on the
                surrounding card/column (onDragOver/onDrop above and on the
                column itself), matching the narrower "draggable" scope
                DocumentsOverviewPage.tsx (F2) already uses for its source
                rows. */}
            <div
              draggable
              onDragStart={handleDragStart(section.id)}
              role="button"
              aria-label={t('common.moveItem', { name: section.titleDe || section.titleEn || t('board.sectionFallback') })}
              title={t('board.dragTitle')}
              style={{
                cursor: 'grab',
                width: '1.5rem',
                textAlign: 'center',
                color: 'var(--muted)',
                userSelect: 'none',
                marginBottom: '-0.5rem',
              }}
            >
              ⠿
            </div>
            <CvSectionEditor
              profileId={profileId}
              section={section}
              onChange={(updated) => updateSection(section.id, updated)}
              onRemove={() => removeSection(section.id)}
            />
          </div>
        ))}
      </div>
    );
  }

  return (
    <>
      <div style={{ display: 'flex', gap: '2rem', flexWrap: 'wrap', marginBottom: '1.5rem' }}>
        {renderColumn('sidebar')}
        {renderColumn('main')}
      </div>

      <AddSectionMenu onAdd={addSection} />
    </>
  );
}
