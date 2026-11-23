import { Fragment, useId, useRef, useState } from 'react';
import type { DragEvent, KeyboardEvent, ReactNode } from 'react';
import { useT } from '../../i18n/index.js';

/** Returns `items` with the element at `from` moved so it ends up at index
 * `to` (in the resulting array). Same array back when nothing moves. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) return items;
  const next = items.slice();
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export interface SortableListProps<T extends { id: string }> {
  items: T[];
  onReorder: (items: T[]) => void;
  /** Accessible name of an item's handle, e.g. "Rust verschieben". */
  itemLabel: (item: T, index: number) => string;
  /** Renders one item; place `handle` where the drag handle should sit. */
  renderItem: (item: T, index: number, handle: ReactNode) => ReactNode;
}

type DropIndicator = { index: number; after: boolean } | null;

/** Reorders a list by dragging an item's ⠿ handle (native HTML5
 * drag-and-drop, like CvSectionsBoard) or, with the handle focused, the
 * ↑/↓ arrow keys. Only the handle is draggable -- the items contain text
 * inputs, whose own text-selection dragging must keep working. Each list
 * instance uses its own drag data type, so nested lists (positions inside an
 * employer, entries inside a skill group) never accept each other's drops. */
export default function SortableList<T extends { id: string }>({
  items,
  onReorder,
  itemLabel,
  renderItem,
}: SortableListProps<T>) {
  const mime = `application/x-cartella-sort-${useId().replace(/[^a-z0-9]/gi, '')}`.toLowerCase();
  const { t } = useT();
  const [indicator, setIndicator] = useState<DropIndicator>(null);
  const itemRefs = useRef(new Map<string, HTMLDivElement>());

  const accepts = (event: DragEvent) => Array.from(event.dataTransfer.types).includes(mime);

  function dropPosition(event: DragEvent<HTMLElement>, index: number): { index: number; after: boolean } {
    const rect = event.currentTarget.getBoundingClientRect();
    return { index, after: rect.height > 0 && event.clientY > rect.top + rect.height / 2 };
  }

  function handleDrop(event: DragEvent<HTMLElement>, index: number) {
    if (!accepts(event)) return;
    event.preventDefault();
    event.stopPropagation();
    setIndicator(null);
    const from = items.findIndex((item) => item.id === event.dataTransfer.getData(mime));
    if (from < 0) return;
    const { after } = dropPosition(event, index);
    // Target slot in the list *without* the dragged item.
    let to = index + (after ? 1 : 0);
    if (from < to) to -= 1;
    const next = moveItem(items, from, to);
    if (next !== items) onReorder(next);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const delta = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = moveItem(items, index, index + delta);
    if (next === items) return;
    onReorder(next);
    // Keep focus on the moved item's handle.
    const id = items[index].id;
    requestAnimationFrame(() =>
      itemRefs.current.get(id)?.querySelector<HTMLElement>('[data-sort-handle]')?.focus(),
    );
  }

  const line = (visible: boolean) => (
    <div
      aria-hidden
      style={{ height: 3, margin: '-2px 0 -1px', borderRadius: 2, background: visible ? 'var(--accent)' : 'transparent' }}
    />
  );

  return (
    <div onDragLeave={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIndicator(null);
    }}>
      {items.map((item, index) => {
        const handle = (
          <span
            data-sort-handle
            draggable
            role="button"
            tabIndex={0}
            aria-label={itemLabel(item, index)}
            title={t('sortable.handleTitle')}
            onDragStart={(event) => {
              event.stopPropagation();
              event.dataTransfer.setData(mime, item.id);
              event.dataTransfer.effectAllowed = 'move';
              const el = itemRefs.current.get(item.id);
              if (el && event.dataTransfer.setDragImage) event.dataTransfer.setDragImage(el, 12, 12);
            }}
            onDragEnd={() => setIndicator(null)}
            onKeyDown={(event) => handleKeyDown(event, index)}
            style={{ cursor: 'grab', color: 'var(--placeholder)', userSelect: 'none', padding: '0 0.25rem', fontSize: '1.1em' }}
          >
            ⠿
          </span>
        );
        return (
          <Fragment key={item.id}>
            {line(indicator?.index === index && !indicator.after)}
            <div
              ref={(el) => {
                if (el) itemRefs.current.set(item.id, el);
                else itemRefs.current.delete(item.id);
              }}
              data-testid={`sortable-item-${item.id}`}
              onDragOver={(event) => {
                if (!accepts(event)) return;
                event.preventDefault();
                event.stopPropagation();
                event.dataTransfer.dropEffect = 'move';
                const next = dropPosition(event, index);
                if (next.index !== indicator?.index || next.after !== indicator.after) setIndicator(next);
              }}
              onDrop={(event) => handleDrop(event, index)}
            >
              {renderItem(item, index, handle)}
            </div>
            {line(indicator?.index === index && indicator.after)}
          </Fragment>
        );
      })}
    </div>
  );
}
