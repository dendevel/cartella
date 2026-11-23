import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CustomListSection } from '@cartella/shared';
import CustomListSectionEditor from './CustomListSectionEditor.js';

const section: CustomListSection = {
  id: 'sec-1',
  type: 'customList',
  titleDe: 'Ehrenamt',
  titleEn: 'Volunteering',
  enabled: true,
  column: 'main',
  groups: [],
};

describe('CustomListSectionEditor', () => {
  it('adds a group with an entry, structurally like SkillsSectionEditor', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<CustomListSectionEditor section={section} onChange={onChange} />);

    await user.click(screen.getByRole('button', { name: 'Gruppe hinzufügen' }));

    expect(onChange).toHaveBeenCalledTimes(1);
    const updated = onChange.mock.calls[0][0] as CustomListSection;
    expect(updated.groups).toHaveLength(1);
    expect(updated.groups[0]).toMatchObject({ titleDe: '', titleEn: '', displayStyle: 'text', entries: [] });
  });

  it('edits a group title and its entries via the shared EntryListEditor', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const sectionWithGroup: CustomListSection = {
      ...section,
      groups: [{ id: 'group-1', titleDe: '', titleEn: '', displayStyle: 'text', entries: [] }],
    };
    render(<CustomListSectionEditor section={sectionWithGroup} onChange={onChange} />);

    await user.type(screen.getByPlaceholderText('Gruppentitel (DE)'), 'X');
    expect(onChange).toHaveBeenLastCalledWith({
      ...sectionWithGroup,
      groups: [{ ...sectionWithGroup.groups[0], titleDe: 'X' }],
    });

    await user.click(screen.getByRole('button', { name: 'Eintrag hinzufügen' }));
    const updated = onChange.mock.calls[onChange.mock.calls.length - 1][0] as CustomListSection;
    expect(updated.groups[0].entries).toHaveLength(1);
  });

  it('renders a remove-section button only when onRemove is provided', () => {
    const onChange = vi.fn();
    const { rerender } = render(<CustomListSectionEditor section={section} onChange={onChange} />);
    expect(screen.queryByRole('button', { name: 'Abschnitt entfernen' })).not.toBeInTheDocument();

    const onRemove = vi.fn();
    rerender(<CustomListSectionEditor section={section} onChange={onChange} onRemove={onRemove} />);
    expect(screen.getByRole('button', { name: 'Abschnitt entfernen' })).toBeInTheDocument();
  });
});
