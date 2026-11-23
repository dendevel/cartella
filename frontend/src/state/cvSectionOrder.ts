import type { CvSection } from '@cartella/shared';

/** Moves the section with `sourceId` into `targetColumn`, positioning it
 * immediately before `targetSectionId` (or at the very end of the whole
 * array if `targetSectionId` is `null`, e.g. dropped on empty column
 * space) -- appending at the very end also guarantees it ends up last
 * within its own column's filtered view, since nothing after it in the
 * array can share its column.
 *
 * Only the *relative* order of same-column sections matters for rendering
 * (buildCvTex filters by column, then keeps each column's slice in array
 * order), so the two column groups never need to stay contiguous in the
 * array. Shared by the form board (`CvSectionsBoard`) and the visual editor
 * so both place a dragged section identically. Returns the input array
 * unchanged when there is nothing to move. */
export function moveSection(
  sections: CvSection[],
  sourceId: string,
  targetColumn: 'sidebar' | 'main',
  targetSectionId: string | null,
): CvSection[] {
  const source = sections.find((section) => section.id === sourceId);
  if (!source) return sections;
  if (sourceId === targetSectionId) return sections;

  const withoutSource = sections.filter((section) => section.id !== sourceId);
  const movedSource: CvSection = source.column === targetColumn ? source : { ...source, column: targetColumn };

  let insertAt = withoutSource.length;
  if (targetSectionId !== null) {
    const targetIndex = withoutSource.findIndex((section) => section.id === targetSectionId);
    if (targetIndex !== -1) insertAt = targetIndex;
  }

  const next = withoutSource.slice();
  next.splice(insertAt, 0, movedSource);
  return next;
}

/** Replaces one section. A column change (e.g. via a "Column" dropdown
 * rather than a drag) moves the section to the end of the array -- i.e.
 * last within its new column -- matching where `moveSection` puts a section
 * dropped onto empty column space. */
export function replaceSection(sections: CvSection[], id: string, updated: CvSection): CvSection[] {
  const previous = sections.find((section) => section.id === id);
  if (previous && previous.column !== updated.column) {
    return [...sections.filter((section) => section.id !== id), updated];
  }
  return sections.map((section) => (section.id === id ? updated : section));
}
