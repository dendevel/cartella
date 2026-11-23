import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import EntryListEditor from './EntryListEditor.js';

describe('EntryListEditor level dots', () => {
  it('sets and clears the 1-5 level by clicking dots', async () => {
    const user = userEvent.setup();
    const onEntriesChange = vi.fn();
    render(
      <EntryListEditor
        entries={[{ id: 'rust', labelDe: 'Rust', labelEn: 'Rust', level: 2 }]}
        displayStyle="dots"
        onEntriesChange={onEntriesChange}
        onDisplayStyleChange={vi.fn()}
      />,
    );

    expect(screen.getByRole('radio', { name: 'Level 2' })).toBeChecked();
    await user.click(screen.getByRole('radio', { name: 'Level 4' }));
    expect(onEntriesChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'rust', level: 4 })]);
    await user.click(screen.getByRole('radio', { name: 'Kein Level' }));
    expect(onEntriesChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'rust', level: undefined })]);
  });

  it('shows no level for text display styles', () => {
    render(
      <EntryListEditor
        entries={[{ id: 'git', labelDe: 'Git', labelEn: 'Git' }]}
        displayStyle="text"
        onEntriesChange={vi.fn()}
        onDisplayStyleChange={vi.fn()}
      />,
    );
    expect(screen.queryByRole('radiogroup', { name: 'Level' })).toBeNull();
  });
});
