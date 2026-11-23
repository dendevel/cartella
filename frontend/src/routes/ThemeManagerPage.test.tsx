import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LayoutDefinition } from '@cartella/shared';
import ThemeManagerPage from './ThemeManagerPage.js';
import * as layoutsApi from '../api/layouts.js';
import * as profilesApi from '../api/profiles.js';

vi.mock('../api/layouts.js');
vi.mock('../api/profiles.js');

const classic: LayoutDefinition = {
  id: 'cartella-classic',
  labelDe: 'Cartella Klassisch',
  labelEn: 'Cartella Classic',
  descriptionDe: 'Farbige Kopfzeile und Seitenleiste.',
  version: '1.0.0',
  author: 'Cartella contributors',
  license: 'AGPL-3.0-or-later',
  source: 'builtIn',
  columns: ['sidebar', 'main'],
  photo: true,
  coverLetter: true,
  colorSlots: [
    { key: 'header', labelDe: 'Kopfzeile', labelEn: 'Header' },
    { key: 'sidebar', labelDe: 'Seitenleiste', labelEn: 'Sidebar' },
  ],
  themes: [{ id: 'classic-grey', labelDe: 'Klassisch Grau', labelEn: 'Classic Grey', builtIn: true, colors: { header: '#404040', sidebar: '#E6E6E6' } }],
};

const plain: LayoutDefinition = {
  id: 'plain',
  labelDe: 'Schlicht',
  labelEn: 'Plain',
  version: '0.1.0',
  source: 'user',
  columns: ['main'],
  photo: false,
  coverLetter: false,
  colorSlots: [{ key: 'accent', labelDe: 'Akzent', labelEn: 'Accent' }],
  themes: [{ id: 'default', labelDe: 'Standard', labelEn: 'Default', builtIn: true, colors: { accent: '#336699' } }],
};

function renderPage() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ThemeManagerPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ThemeManagerPage', () => {
  beforeEach(() => {
    vi.mocked(layoutsApi.listLayouts).mockResolvedValue([classic, plain]);
    vi.mocked(layoutsApi.listLayoutProblems).mockResolvedValue([
      { folder: 'broken', source: 'user', message: 'layout.json is missing' },
    ]);
    vi.mocked(layoutsApi.renderDesignPreview).mockResolvedValue(new Blob(['%PDF-']));
    vi.mocked(profilesApi.listProfiles).mockResolvedValue([]);
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
  });

  it('shows the layout details, its colour slots and broken layout folders', async () => {
    renderPage();
    expect(await screen.findByText('Farbige Kopfzeile und Seitenleiste.')).toBeInTheDocument();
    expect(screen.getByText(/Version 1\.0\.0 · von Cartella contributors · Lizenz: AGPL-3\.0-or-later/)).toBeInTheDocument();
    expect(screen.getByLabelText('Kopfzeile', { exact: false })).toBeInTheDocument();
    expect(screen.getByLabelText('Seitenleiste', { exact: false })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Layout entfernen' })).not.toBeInTheDocument();
    expect(screen.getByText('broken')).toBeInTheDocument();
  });

  it('switches to an installed layout with its own slots and lets the user remove it', async () => {
    const user = userEvent.setup();
    vi.mocked(layoutsApi.removeLayout).mockResolvedValue(undefined);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderPage();

    await user.selectOptions(await screen.findByLabelText('Layout'), 'plain');
    expect(screen.getByLabelText('Akzent', { exact: false })).toBeInTheDocument();
    expect(screen.queryByLabelText('Kopfzeile', { exact: false })).not.toBeInTheDocument();
    expect(screen.getByText('Einspaltig: alle Abschnitte stehen in der Hauptspalte.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Layout entfernen' }));
    await waitFor(() => expect(layoutsApi.removeLayout).toHaveBeenCalledWith('plain'));
  });

  it('installs a layout from a zip file', async () => {
    vi.mocked(layoutsApi.installLayout).mockResolvedValue(plain);
    renderPage();
    await screen.findByText('Farbige Kopfzeile und Seitenleiste.');

    const file = new File(['zip'], 'plain.zip', { type: 'application/zip' });
    fireEvent.change(screen.getByTestId('layout-zip-input'), { target: { files: [file] } });

    await waitFor(() => expect(layoutsApi.installLayout).toHaveBeenCalledWith(file));
    expect(await screen.findByText('„Schlicht“ wurde installiert.')).toBeInTheDocument();
  });
});
