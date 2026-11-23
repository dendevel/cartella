import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application } from '@cartella/shared';
import ApplicationListPage from './ApplicationListPage.js';
import * as applicationsApi from '../api/applications.js';
import * as profilesApi from '../api/profiles.js';

vi.mock('../api/applications.js');
vi.mock('../api/profiles.js');

function application(id: string, employer: string, extra: Partial<Application> = {}): Application {
  return {
    id,
    profileId: 'profile-1',
    employer,
    position: 'Architekt',
    language: 'de',
    layout: 'cartella-classic',
    theme: 'classic-grey',
    bundles: [],
    createdAt: '2026-09-01T10:00:00.000Z',
    updatedAt: '2026-09-02T10:00:00.000Z',
    ...extra,
  };
}

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications']}>
        <Routes>
          <Route path="/profiles/:id/applications" element={<ApplicationListPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ApplicationListPage', () => {
  beforeEach(() => {
    vi.mocked(profilesApi.getProfile).mockResolvedValue({
      id: 'profile-1',
      displayName: 'Ada Lovelace',
      personalData: { firstName: 'Ada', lastName: 'Lovelace' },
      baseCv: { sections: [] },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    });
  });

  it('lists every application with links to reopen it and its documents', async () => {
    vi.mocked(applicationsApi.listApplications).mockResolvedValue([
      application('app-1', 'Acme GmbH', { coverLetter: { recipientCompany: 'Acme', subject: 'x', salutation: 'x', paragraphs: [], closing: 'x' } }),
      application('app-2', 'Globex AG', { cvOverride: { sections: [] } }),
    ]);
    renderPage();

    expect(await screen.findByText('Acme GmbH')).toBeInTheDocument();
    expect(screen.getByText('Globex AG')).toBeInTheDocument();
    expect(screen.getByText(/Anschreiben: vorhanden/)).toBeInTheDocument();
    expect(screen.getByText(/Lebenslauf: angepasst/)).toBeInTheDocument();

    const openLinks = screen.getAllByRole('link', { name: 'Öffnen' });
    expect(openLinks[0]).toHaveAttribute('href', '/profiles/profile-1/applications/app-1');
    expect(screen.getAllByRole('link', { name: 'Anschreiben' })[1]).toHaveAttribute(
      'href',
      '/profiles/profile-1/applications/app-2/cover-letter',
    );
  });

  it('shows an empty state', async () => {
    vi.mocked(applicationsApi.listApplications).mockResolvedValue([]);
    renderPage();
    expect(await screen.findByText('Noch keine Bewerbungen angelegt.')).toBeInTheDocument();
  });

  it('deletes an application only after confirmation', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationsApi.listApplications).mockResolvedValue([application('app-1', 'Acme GmbH')]);
    vi.mocked(applicationsApi.deleteApplication).mockResolvedValue(undefined);
    const confirm = vi.spyOn(window, 'confirm');
    renderPage();

    confirm.mockReturnValueOnce(false);
    await user.click(await screen.findByRole('button', { name: 'Löschen' }));
    expect(applicationsApi.deleteApplication).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    await user.click(screen.getByRole('button', { name: 'Löschen' }));
    await waitFor(() => expect(applicationsApi.deleteApplication).toHaveBeenCalledWith('profile-1', 'app-1'));
    confirm.mockRestore();
  });
});
