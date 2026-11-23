import { useState } from 'react';
import { createEvent, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import SortableList, { moveItem } from './SortableList.js';

type Item = { id: string; name: string };

function fakeDataTransfer(): DataTransfer {
  const data = new Map<string, string>();
  return {
    setData: (type: string, value: string) => void data.set(type, value),
    getData: (type: string) => data.get(type) ?? '',
    get types() {
      return Array.from(data.keys());
    },
    effectAllowed: 'all',
    dropEffect: 'move',
  } as unknown as DataTransfer;
}

function Harness({ initial, nested = false }: { initial: Item[]; nested?: boolean }) {
  const [items, setItems] = useState(initial);
  const [inner, setInner] = useState<Item[]>([
    { id: 'x', name: 'X' },
    { id: 'y', name: 'Y' },
  ]);
  return (
    <>
      <output data-testid="order">{items.map((i) => i.name).join(',')}</output>
      <output data-testid="inner-order">{inner.map((i) => i.name).join(',')}</output>
      <SortableList
        items={items}
        onReorder={setItems}
        itemLabel={(item) => `${item.name} verschieben`}
        renderItem={(item, index, handle) => (
          <div>
            {handle} {item.name}
            {nested && index === 0 && (
              <SortableList
                items={inner}
                onReorder={setInner}
                itemLabel={(i) => `${i.name} verschieben`}
                renderItem={(i, _, h) => (
                  <div>
                    {h} {i.name}
                  </div>
                )}
              />
            )}
          </div>
        )}
      />
    </>
  );
}

const items: Item[] = ['A', 'B', 'C'].map((name) => ({ id: name.toLowerCase(), name }));

function drag(fromLabel: string, toItemId: string, clientY: number) {
  const dataTransfer = fakeDataTransfer();
  fireEvent.dragStart(screen.getByRole('button', { name: fromLabel }), { dataTransfer });
  const target = screen.getByTestId(`sortable-item-${toItemId}`);
  // jsdom has no layout: every rect is 0x0 at the top, so clientY > 0 is "lower half".
  target.getBoundingClientRect = () => ({ top: 0, height: 20, bottom: 20, left: 0, right: 0, width: 0, x: 0, y: 0, toJSON() {} });
  // jsdom has no DragEvent, so clientY must be attached by hand.
  for (const create of [createEvent.dragOver, createEvent.drop]) {
    const event = create(target, { dataTransfer });
    Object.defineProperty(event, 'clientY', { value: clientY });
    fireEvent(target, event);
  }
}

describe('moveItem', () => {
  it('moves an element to a new index and leaves no-ops alone', () => {
    expect(moveItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a']);
    expect(moveItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b']);
    const same = ['a', 'b'];
    expect(moveItem(same, 1, 1)).toBe(same);
    expect(moveItem(same, 0, 5)).toBe(same);
  });
});

describe('SortableList', () => {
  it('reorders by dragging a handle above or below another item', () => {
    render(<Harness initial={items} />);
    drag('A verschieben', 'c', 15); // lower half of C -> after C
    expect(screen.getByTestId('order')).toHaveTextContent('B,C,A');
    drag('A verschieben', 'b', 5); // upper half of B -> before B
    expect(screen.getByTestId('order')).toHaveTextContent('A,B,C');
  });

  it('reorders with the arrow keys on a focused handle', () => {
    render(<Harness initial={items} />);
    fireEvent.keyDown(screen.getByRole('button', { name: 'B verschieben' }), { key: 'ArrowUp' });
    expect(screen.getByTestId('order')).toHaveTextContent('B,A,C');
    fireEvent.keyDown(screen.getByRole('button', { name: 'B verschieben' }), { key: 'ArrowUp' });
    expect(screen.getByTestId('order')).toHaveTextContent('B,A,C');
  });

  it('keeps nested lists separate', () => {
    render(<Harness initial={items} nested />);
    drag('X verschieben', 'c', 15); // inner item dropped on an outer item: ignored
    expect(screen.getByTestId('order')).toHaveTextContent('A,B,C');
    expect(screen.getByTestId('inner-order')).toHaveTextContent('X,Y');
    drag('X verschieben', 'y', 15);
    expect(screen.getByTestId('inner-order')).toHaveTextContent('Y,X');
    expect(screen.getByTestId('order')).toHaveTextContent('A,B,C');
  });
});
