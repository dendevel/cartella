import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application } from '@cartella/shared';
import CoverLetterEditorPage from './CoverLetterEditorPage.js';
import * as applicationsApi from '../api/applications.js';
import * as profilesApi from '../api/profiles.js';

vi.mock('../api/applications.js');
vi.mock('../api/profiles.js');

const baseApplication: Application = {
  id: 'application-1',
  profileId: 'profile-1',
  employer: 'Acme GmbH',
  position: 'Backend-Entwicklerin',
  language: 'de',
  layout: 'cartella-classic',
  theme: 'classic-grey',
  bundles: [],
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications/application-1/cover-letter']}>
        <Routes>
          <Route
            path="/profiles/:id/applications/:applicationId/cover-letter"
            element={<CoverLetterEditorPage />}
          />
          <Route path="/profiles/:id/applications/:applicationId/cv" element={<p>CV-Seite</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CoverLetterEditorPage', () => {
  beforeEach(() => {
    // Call counts reset globally between tests (see src/testSetup.ts); this
    // beforeEach only needs to (re-)install mock implementations, which
    // vi.clearAllMocks() does not remove.
    vi.mocked(applicationsApi.saveCoverLetter).mockImplementation(async (_id, _applicationId, coverLetter) => coverLetter);
    vi.mocked(applicationsApi.deleteCoverLetter).mockResolvedValue(undefined);
    vi.mocked(profilesApi.getProfile).mockResolvedValue({
      id: 'profile-1',
      displayName: 'Ada Lovelace',
      personalData: { firstName: 'Ada', lastName: 'Lovelace', city: 'London' },
      baseCv: { sections: [] },
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
    } as unknown as Awaited<ReturnType<typeof profilesApi.getProfile>>);
    // The tests below work with all fields at once (form mode); the visual
    // mode has its own tests at the end.
    window.localStorage.setItem('cartella.coverLetterEditorMode', 'form');
  });

  it('prefills recipient/subject from the application and a salutation/closing in its language when no cover letter exists yet', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    renderPage();

    expect(await screen.findByLabelText('Firma *')).toHaveValue('Acme GmbH');
    expect(screen.getByLabelText('Betreff *')).toHaveValue('Backend-Entwicklerin');
    expect(screen.getByLabelText('Anrede *')).toHaveValue('Sehr geehrte Damen und Herren,');
    expect(screen.getByLabelText('Grußformel *')).toHaveValue('Mit freundlichen Grüßen');
    expect(screen.queryByRole('button', { name: 'Anschreiben entfernen' })).not.toBeInTheDocument();
  });

  it('shows the actual saved values instead of employer/position when a cover letter already exists', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue({
      ...baseApplication,
      coverLetter: {
        recipientCompany: 'Andere Firma GmbH',
        subject: 'Ein anderer Betreff',
        salutation: 'Sehr geehrte Frau Musterfrau,',
        paragraphs: ['Erster Absatz.'],
        closing: 'Mit freundlichen Grüßen',
      },
    });
    renderPage();

    expect(await screen.findByLabelText('Firma *')).toHaveValue('Andere Firma GmbH');
    expect(screen.getByLabelText('Betreff *')).toHaveValue('Ein anderer Betreff');
    expect(screen.getByLabelText('Absätze (eine Zeile je Absatz)')).toHaveValue('Erster Absatz.');
    expect(await screen.findByRole('button', { name: 'Anschreiben entfernen' })).toBeInTheDocument();
  });

  it('does not autosave keystrokes -- only the explicit "Speichern" click persists edits', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    const user = userEvent.setup();
    renderPage();

    const salutation = await screen.findByLabelText('Anrede *');
    await user.clear(salutation);
    await user.type(salutation, 'Sehr geehrte Damen und Herren,');
    await user.clear(screen.getByLabelText('Grußformel *'));
    await user.type(screen.getByLabelText('Grußformel *'), 'Mit freundlichen Grüßen');

    expect(applicationsApi.saveCoverLetter).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(applicationsApi.saveCoverLetter).toHaveBeenCalledTimes(1));
    expect(applicationsApi.saveCoverLetter).toHaveBeenCalledWith(
      'profile-1',
      'application-1',
      expect.objectContaining({
        recipientCompany: 'Acme GmbH',
        subject: 'Backend-Entwicklerin',
        salutation: 'Sehr geehrte Damen und Herren,',
        closing: 'Mit freundlichen Grüßen',
      }),
    );

    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
  });

  it('splits the paragraphs textarea one line per paragraph, with an empty textarea round-tripping to no paragraphs', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    const user = userEvent.setup();
    renderPage();

    await screen.findByLabelText('Anrede *');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(applicationsApi.saveCoverLetter).toHaveBeenCalledTimes(1));

    expect(applicationsApi.saveCoverLetter).toHaveBeenLastCalledWith(
      'profile-1',
      'application-1',
      expect.objectContaining({ paragraphs: [] }),
    );

    await user.type(screen.getByLabelText('Absätze (eine Zeile je Absatz)'), 'Erster Absatz.{enter}Zweiter Absatz.');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));
    await waitFor(() => expect(applicationsApi.saveCoverLetter).toHaveBeenCalledTimes(2));

    expect(applicationsApi.saveCoverLetter).toHaveBeenLastCalledWith(
      'profile-1',
      'application-1',
      expect.objectContaining({ paragraphs: ['Erster Absatz.', 'Zweiter Absatz.'] }),
    );
  });

  it('requires recipientCompany/subject/salutation/closing before saving', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue({
      ...baseApplication,
      employer: '',
      position: '',
    });
    const user = userEvent.setup();
    renderPage();

    await screen.findByLabelText('Firma *');
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(
      await screen.findByText('Empfänger-Firma, Betreff, Anrede und Grußformel sind erforderlich.'),
    ).toBeInTheDocument();
    expect(applicationsApi.saveCoverLetter).not.toHaveBeenCalled();
  });

  it('removes an existing cover letter and resets the form back to the employer/position prefill', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue({
      ...baseApplication,
      coverLetter: {
        recipientCompany: 'Andere Firma GmbH',
        subject: 'Ein anderer Betreff',
        salutation: 'Sehr geehrte Frau Musterfrau,',
        paragraphs: ['Erster Absatz.'],
        closing: 'Mit freundlichen Grüßen',
      },
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Anschreiben entfernen' }));

    await waitFor(() => expect(applicationsApi.deleteCoverLetter).toHaveBeenCalledWith('profile-1', 'application-1'));
    expect(await screen.findByLabelText('Firma *')).toHaveValue('Acme GmbH');
    expect(screen.getByLabelText('Betreff *')).toHaveValue('Backend-Entwicklerin');
    expect(screen.queryByRole('button', { name: 'Anschreiben entfernen' })).not.toBeInTheDocument();
  });

  it('"Ohne Anschreiben weiter" skips the step and opens the CV without saving a letter', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    vi.mocked(applicationsApi.updateApplication).mockResolvedValue({
      ...baseApplication,
      coverLetterSkippedAt: '2024-01-02T00:00:00.000Z',
    });
    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Ohne Anschreiben weiter' }));

    expect(await screen.findByText('CV-Seite')).toBeInTheDocument();
    expect(applicationsApi.updateApplication).toHaveBeenCalledWith('profile-1', 'application-1', {
      coverLetterSkipped: true,
    });
    expect(applicationsApi.saveCoverLetter).not.toHaveBeenCalled();
  });

  it('does not offer skipping once a cover letter exists', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue({
      ...baseApplication,
      coverLetter: {
        recipientCompany: 'Acme GmbH',
        subject: 'Bewerbung',
        salutation: 'Hallo,',
        paragraphs: [],
        closing: 'Grüße',
      },
    });
    renderPage();
    await screen.findByLabelText('Firma *');
    expect(screen.queryByRole('button', { name: 'Ohne Anschreiben weiter' })).not.toBeInTheDocument();
  });

  describe('visual mode', () => {
    beforeEach(() => {
      window.localStorage.setItem('cartella.coverLetterEditorMode', 'visual');
    });

    it('opens the clicked part of the letter in the side panel and updates the preview live', async () => {
      const user = userEvent.setup();
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Empfänger' }));
      const panel = screen.getByTestId('letter-panel');
      const department = within(panel).getByLabelText('Abteilung');
      await user.type(department, 'Personalabteilung');

      expect(screen.getByTestId('cover-letter-preview-recipient')).toHaveTextContent('Acme GmbHPersonalabteilung');
      // Live only -- nothing is saved until "Speichern".
      expect(applicationsApi.saveCoverLetter).not.toHaveBeenCalled();
    });

    it('shows the sender from the profile in the preview', async () => {
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
      renderPage();
      const preview = await screen.findByTestId('cover-letter-preview');
      await waitFor(() => expect(preview).toHaveTextContent('Ada Lovelace'));
      expect(preview).toHaveTextContent('London,');
    });

    it('"Weiter: Lebenslauf" saves pending edits before moving on', async () => {
      const user = userEvent.setup();
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
      renderPage();

      await user.click(await screen.findByRole('button', { name: 'Betreff' }));
      await user.type(within(screen.getByTestId('letter-panel')).getByLabelText('Betreff *'), ' (m/w/d)');
      await user.click(screen.getByRole('button', { name: /Weiter: Lebenslauf/ }));

      await waitFor(() => expect(applicationsApi.saveCoverLetter).toHaveBeenCalledTimes(1));
      expect(vi.mocked(applicationsApi.saveCoverLetter).mock.calls[0]?.[2].subject).toBe('Backend-Entwicklerin (m/w/d)');
    });
  });
});
