import { render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application, LayoutDefinition } from '@cartella/shared';
import ApplicationDetailPage from './ApplicationDetailPage.js';
import * as applicationsApi from '../api/applications.js';
import * as layoutsApi from '../api/layouts.js';

vi.mock('../api/applications.js');
vi.mock('../api/layouts.js');

const colors = { header: '#111111' };

const layouts: LayoutDefinition[] = [
  {
    id: 'cartella-classic',
    labelDe: 'Cartella Klassisch',
    labelEn: 'Cartella Classic',
    version: '1.0.0',
    source: 'builtIn',
    columns: ['sidebar', 'main'],
    photo: true,
    coverLetter: true,
    colorSlots: [{ key: 'header', labelDe: 'Kopfzeile', labelEn: 'Header' }],
    themes: [
      { id: 'classic-grey', labelDe: 'Hell', labelEn: 'Light', builtIn: true, colors },
      { id: 'charcoal-teal', labelDe: 'Dunkel', labelEn: 'Dark', builtIn: true, colors },
    ],
  },
];

const application: Application = {
  id: 'app-1',
  profileId: 'profile-1',
  employer: 'Acme GmbH',
  position: 'Architekt',
  language: 'de',
  layout: 'cartella-classic',
  theme: 'classic-grey',
  bundles: [],
  createdAt: '2026-09-01T10:00:00.000Z',
  updatedAt: '2026-09-01T10:00:00.000Z',
};

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications/app-1']}>
        <Routes>
          <Route path="/profiles/:id/applications/:applicationId" element={<ApplicationDetailPage />} />
          <Route path="/profiles/:id/applications" element={<p>Liste</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ApplicationDetailPage', () => {
  beforeEach(() => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(application);
    vi.mocked(layoutsApi.listLayouts).mockResolvedValue(layouts);
    vi.mocked(applicationsApi.updateApplication).mockImplementation(async (_p, _a, input) => ({
      ...application,
      ...input,
    }));
  });

  it('shows the four steps with links to the cover letter, CV and export', async () => {
    renderPage();
    const coverLetterTile = await screen.findByTestId('step-tile-coverLetter');
    expect(within(coverLetterTile).getByRole('link', { name: /Anschreiben verfassen/ })).toHaveAttribute(
      'href',
      '/profiles/profile-1/applications/app-1/cover-letter',
    );
    expect(within(screen.getByTestId('step-tile-cv')).getByRole('link', { name: /Lebenslauf prüfen/ })).toHaveAttribute(
      'href',
      '/profiles/profile-1/applications/app-1/cv',
    );
    expect(within(screen.getByTestId('step-tile-export')).getByRole('link', { name: /Exportieren/ })).toHaveAttribute(
      'href',
      '/profiles/profile-1/applications/app-1/documents',
    );
  });

  it('marks finished steps and highlights the first open one as next', async () => {
    renderPage();
    const details = await screen.findByTestId('step-tile-details');
    expect(details).toHaveClass('done');
    // No cover letter yet: that's the next step.
    expect(screen.getByTestId('step-tile-coverLetter')).toHaveClass('next');
    expect(screen.getByTestId('step-tile-cv')).not.toHaveClass('done');
    expect(screen.getByText('1 von 4 Schritten erledigt')).toBeInTheDocument();
  });

  it('skips the optional cover letter so the CV becomes the next step', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationsApi.updateApplication).mockResolvedValue({
      ...application,
      coverLetterSkippedAt: '2026-09-02T10:00:00.000Z',
    });
    renderPage();

    const coverLetterTile = await screen.findByTestId('step-tile-coverLetter');
    await user.click(within(coverLetterTile).getByRole('button', { name: 'Überspringen' }));

    expect(applicationsApi.updateApplication).toHaveBeenCalledWith('profile-1', 'app-1', { coverLetterSkipped: true });
    await waitFor(() => expect(screen.getByTestId('step-tile-cv')).toHaveClass('next'));
    expect(screen.getByTestId('step-tile-coverLetter')).toHaveClass('done');
    expect(within(screen.getByTestId('step-tile-coverLetter')).getByText('Übersprungen')).toBeInTheDocument();
    expect(
      within(screen.getByTestId('step-tile-coverLetter')).queryByRole('button', { name: 'Überspringen' }),
    ).not.toBeInTheDocument();
    expect(screen.getByText('2 von 4 Schritten erledigt')).toBeInTheDocument();
  });

  it('edits the details after the fact and saves only on click', async () => {
    const user = userEvent.setup();
    renderPage();

    const position = await screen.findByLabelText('Position *');
    expect(screen.getByRole('button', { name: 'Speichern' })).toBeDisabled();

    await user.clear(position);
    await user.type(position, 'Lead Architekt');
    await user.click(screen.getByLabelText('Englisch'));
    expect(screen.getByText('Ungespeicherte Änderungen')).toBeInTheDocument();
    expect(applicationsApi.updateApplication).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() =>
      expect(applicationsApi.updateApplication).toHaveBeenCalledWith('profile-1', 'app-1', {
        employer: 'Acme GmbH',
        position: 'Lead Architekt',
        language: 'en',
        layout: 'cartella-classic',
        theme: 'classic-grey',
      }),
    );
    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
  });

  it('refuses to save an empty employer', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.clear(await screen.findByLabelText('Arbeitgeber *'));
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    expect(screen.getByText('Arbeitgeber und Position sind erforderlich.')).toBeInTheDocument();
    expect(applicationsApi.updateApplication).not.toHaveBeenCalled();
  });
});
