import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { CustomListSection, TextBlockSection } from '@cartella/shared';
import AddSectionMenu from './AddSectionMenu.js';

describe('AddSectionMenu', () => {
  it('creates a customList section (the default type) with the entered titles', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddSectionMenu onAdd={onAdd} />);

    await user.type(screen.getByLabelText('Titel (DE)'), 'Ehrenamt');
    await user.type(screen.getByLabelText('Titel (EN)'), 'Volunteering');
    await user.click(screen.getByRole('button', { name: 'Abschnitt hinzufügen' }));

    expect(onAdd).toHaveBeenCalledTimes(1);
    const created = onAdd.mock.calls[0][0] as CustomListSection;
    expect(created.type).toBe('customList');
    expect(created.titleDe).toBe('Ehrenamt');
    expect(created.titleEn).toBe('Volunteering');
    expect(created.enabled).toBe(true);
    expect(created.column).toBe('main');
    expect(created.groups).toEqual([]);
    expect(created.id).toBeTruthy();
  });

  it('creates a textBlock section when that type is selected', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddSectionMenu onAdd={onAdd} />);

    await user.selectOptions(screen.getByLabelText('Typ'), 'Textblock');
    await user.type(screen.getByLabelText('Titel (DE)'), 'Motivation');
    await user.type(screen.getByLabelText('Titel (EN)'), 'Motivation');
    await user.click(screen.getByRole('button', { name: 'Abschnitt hinzufügen' }));

    expect(onAdd).toHaveBeenCalledTimes(1);
    const created = onAdd.mock.calls[0][0] as TextBlockSection;
    expect(created.type).toBe('textBlock');
    expect(created.bodyDe).toBe('');
    expect(created.bodyEn).toBe('');
  });

  it('clears the title fields after adding, so a second add does not repeat the same titles', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    render(<AddSectionMenu onAdd={onAdd} />);

    await user.type(screen.getByLabelText('Titel (DE)'), 'Erster');
    await user.click(screen.getByRole('button', { name: 'Abschnitt hinzufügen' }));

    expect(screen.getByLabelText('Titel (DE)')).toHaveValue('');
  });
});
