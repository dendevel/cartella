import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ColorSlot, ThemeDefinition } from '@cartella/shared';
import ThemeEditor from './ThemeEditor.js';
import * as layoutsApi from '../../api/layouts.js';

vi.mock('../../api/layouts.js');

const colorSlots: ColorSlot[] = [
  { key: 'header', labelDe: 'Kopfzeile', labelEn: 'Header', hintDe: 'Hintergrund oben' },
  { key: 'accent', labelDe: 'Akzent', labelEn: 'Accent' },
];

const builtInTheme: ThemeDefinition = {
  id: 'charcoal-teal',
  labelDe: 'Anthrazit',
  labelEn: 'Charcoal',
  builtIn: true,
  colors: { header: '#2eb6e1', accent: '#e1592e' },
};

const customTheme: ThemeDefinition = {
  ...builtInTheme,
  id: 'custom-theme-1',
  labelDe: 'Mein Theme',
  labelEn: 'My Theme',
  builtIn: false,
};

function renderEditor(theme: ThemeDefinition, overrides: Partial<Parameters<typeof ThemeEditor>[0]> = {}) {
  const queryClient = new QueryClient();
  const onDuplicated = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <ThemeEditor layoutId="cartella-classic" colorSlots={colorSlots} theme={theme} onDuplicated={onDuplicated} onSaved={onSaved} {...overrides} />
    </QueryClientProvider>,
  );
  return { onDuplicated, onSaved };
}

describe('ThemeEditor', () => {
  beforeEach(() => {
    vi.mocked(layoutsApi.duplicateTheme).mockResolvedValue(customTheme);
    vi.mocked(layoutsApi.updateTheme).mockResolvedValue(customTheme);
    vi.mocked(layoutsApi.deleteTheme).mockResolvedValue(undefined);
  });

  it('disables every color field and hides the save button for a built-in theme', () => {
    renderEditor(builtInTheme);

    expect(screen.getByLabelText('Kopfzeile', { exact: false })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument();
    expect(
      screen.getByText('Voreingestellte Themes können nicht bearbeitet werden. Zum Anpassen zuerst duplizieren.'),
    ).toBeInTheDocument();
  });

  it('allows editing and saving colors for a custom theme', async () => {
    const user = userEvent.setup();
    const { onSaved } = renderEditor(customTheme);

    expect(screen.getByLabelText('Kopfzeile', { exact: false })).not.toBeDisabled();

    // `<input type="color">` isn't an "editable" element as far as
    // `userEvent.type`/`clear` are concerned (real browsers open a native
    // color picker instead of accepting keystrokes) -- `fireEvent.change`
    // is the standard way to simulate a color picker selection in jsdom.
    const colorInput = screen.getByLabelText('Kopfzeile', { exact: false }) as HTMLInputElement;
    fireEvent.change(colorInput, { target: { value: '#abcdef' } });

    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(layoutsApi.updateTheme).toHaveBeenCalledTimes(1));
    expect(layoutsApi.updateTheme).toHaveBeenCalledWith(
      'cartella-classic',
      'custom-theme-1',
      { header: '#abcdef', accent: '#e1592e' },
    );
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(customTheme));
  });

  it('duplicates a built-in theme into a new custom theme', async () => {
    const user = userEvent.setup();
    const { onDuplicated } = renderEditor(builtInTheme);

    const labelDeInput = screen.getByLabelText('Name (Deutsch)');
    expect(labelDeInput).toHaveValue('Anthrazit (Kopie)');

    await user.click(screen.getByRole('button', { name: 'Duplizieren' }));

    await waitFor(() => expect(layoutsApi.duplicateTheme).toHaveBeenCalledTimes(1));
    expect(layoutsApi.duplicateTheme).toHaveBeenCalledWith(
      'cartella-classic',
      'charcoal-teal',
      'Anthrazit (Kopie)',
      'Charcoal (Copy)',
    );
    await waitFor(() => expect(onDuplicated).toHaveBeenCalledWith(customTheme));
  });

  it('also offers duplicating an already-custom theme', () => {
    renderEditor(customTheme);
    expect(screen.getByRole('button', { name: 'Duplizieren' })).toBeInTheDocument();
  });

  it('hides the delete button for a built-in theme', () => {
    renderEditor(builtInTheme);
    expect(screen.queryByRole('button', { name: 'Löschen' })).not.toBeInTheDocument();
  });

  it('deletes a custom theme after confirming', async () => {
    const user = userEvent.setup();
    const onDeleted = vi.fn();
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderEditor(customTheme, { onDeleted });

    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    await waitFor(() => expect(layoutsApi.deleteTheme).toHaveBeenCalledWith('cartella-classic', 'custom-theme-1'));
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith('custom-theme-1'));
  });

  it('does not delete when the confirmation dialog is cancelled', async () => {
    const user = userEvent.setup();
    vi.spyOn(window, 'confirm').mockReturnValue(false);
    renderEditor(customTheme);

    await user.click(screen.getByRole('button', { name: 'Löschen' }));

    expect(layoutsApi.deleteTheme).not.toHaveBeenCalled();
  });
});
