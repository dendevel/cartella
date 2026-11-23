import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application, CvDocument } from '@cartella/shared';
import ApplicationCvEditorPage from './ApplicationCvEditorPage.js';
import * as applicationsApi from '../api/applications.js';
import * as photoApi from '../api/photo.js';
import * as profilesApi from '../api/profiles.js';

vi.mock('../api/applications.js');
vi.mock('../api/profiles.js');
vi.mock('../api/photo.js');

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

const baseCv: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: true,
      column: 'main',
      bodyDe: 'Basis-Text.',
      bodyEn: 'Base text.',
    },
  ],
};

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications/application-1/cv']}>
        <Routes>
          <Route path="/profiles/:id/applications/:applicationId/cv" element={<ApplicationCvEditorPage />} />
          <Route path="/profiles/:id/applications/:applicationId/documents" element={<p>Dokumente-Seite</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('ApplicationCvEditorPage', () => {
  beforeEach(() => {
    // These tests cover the classic form board; the visual editor has its own.
    window.localStorage.setItem('cartella.cvEditorMode', 'form');
    vi.mocked(photoApi.hasPhoto).mockResolvedValue(false);
    vi.mocked(profilesApi.getProfile).mockResolvedValue({
      id: 'profile-1',
      displayName: 'Ada Lovelace',
      personalData: { firstName: 'Ada', lastName: 'Lovelace' },
      baseCv: baseCv,
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
    });
    vi.mocked(applicationsApi.saveCvOverride).mockImplementation(async (_id, _applicationId, cv) => cv);
    vi.mocked(applicationsApi.deleteCvOverride).mockResolvedValue(undefined);
  });

  it('shows the profile CV read-only, labeled as not application-specific, when no override exists', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);

    renderPage();

    expect(await screen.findByText('Profil-Lebenslauf (nicht bewerbungsspezifisch)')).toBeInTheDocument();
    expect(screen.getByText('Profil')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Für diese Bewerbung anpassen' })).toBeInTheDocument();

    // Read-only mode must not render the editable form (no Speichern button,
    // no text inputs bound to the CV) -- otherwise edits would look possible
    // but silently go nowhere.
    expect(screen.queryByRole('button', { name: 'Speichern' })).not.toBeInTheDocument();
    expect(applicationsApi.saveCvOverride).not.toHaveBeenCalled();
  });

  it('switches into the full editor once "Für diese Bewerbung anpassen" creates an override', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);
    vi.mocked(applicationsApi.createCvOverride).mockImplementation(async () => {
      // Once the override exists, both the application and the effective CV
      // reflect it -- the page re-fetches both after the mutation succeeds.
      vi.mocked(applicationsApi.getApplication).mockResolvedValue({ ...baseApplication, cvOverride: baseCv });
      return baseCv;
    });

    renderPage();

    await user.click(await screen.findByRole('button', { name: 'Für diese Bewerbung anpassen' }));

    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Zurücksetzen auf Profil-CV' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'In Stammdaten übernehmen' })).toBeInTheDocument();
    expect(screen.queryByText('Profil-Lebenslauf (nicht bewerbungsspezifisch)')).not.toBeInTheDocument();
  });

  it('does not autosave keystrokes -- only the explicit "Speichern" click persists edits', async () => {
    const user = userEvent.setup();
    const applicationWithOverride: Application = { ...baseApplication, cvOverride: baseCv };
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(applicationWithOverride);
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);

    renderPage();

    const textBody = await screen.findByLabelText('Text (DE)');
    await user.clear(textBody);
    await user.type(textBody, 'Angepasster Text');

    expect(applicationsApi.saveCvOverride).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(applicationsApi.saveCvOverride).toHaveBeenCalledTimes(1));
    const [savedProfileId, savedApplicationId, savedDoc] = vi.mocked(applicationsApi.saveCvOverride).mock.calls[0];
    expect(savedProfileId).toBe('profile-1');
    expect(savedApplicationId).toBe('application-1');
    const textBlock = savedDoc.sections.find((section) => section.type === 'textBlock');
    expect(textBlock && 'bodyDe' in textBlock ? textBlock.bodyDe : undefined).toBe('Angepasster Text');

    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
  });

  it('saves unsaved edits before promoting them into the profile CV, and confirms afterwards', async () => {
    const user = userEvent.setup();
    const applicationWithOverride: Application = { ...baseApplication, cvOverride: baseCv };
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(applicationWithOverride);
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);
    vi.mocked(applicationsApi.promoteCvOverrideToProfile).mockImplementation(async () => {
      // After promoting, the backend has removed the override.
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
      return baseApplication;
    });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);

    renderPage();

    const textBody = await screen.findByLabelText('Text (DE)');
    await user.clear(textBody);
    await user.type(textBody, 'Für alle Bewerbungen');
    await user.click(screen.getByRole('button', { name: 'In Stammdaten übernehmen' }));

    await waitFor(() => expect(applicationsApi.promoteCvOverrideToProfile).toHaveBeenCalledTimes(1));
    // The edit was persisted first, so the promoted override contains it.
    expect(applicationsApi.saveCvOverride).toHaveBeenCalledTimes(1);
    const [, , savedDoc] = vi.mocked(applicationsApi.saveCvOverride).mock.calls[0];
    const textBlock = savedDoc.sections.find((section) => section.type === 'textBlock');
    expect(textBlock && 'bodyDe' in textBlock ? textBlock.bodyDe : undefined).toBe('Für alle Bewerbungen');
    expect(vi.mocked(applicationsApi.saveCvOverride).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(applicationsApi.promoteCvOverrideToProfile).mock.invocationCallOrder[0],
    );

    expect(await screen.findByText(/In die Stammdaten übernommen/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Stamm-Lebenslauf' })).toHaveAttribute('href', '/profiles/profile-1/cv');
    confirm.mockRestore();
  });

  it('does not promote when the confirmation is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(applicationsApi.getApplication).mockResolvedValue({ ...baseApplication, cvOverride: baseCv });
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    renderPage();
    await user.click(await screen.findByRole('button', { name: 'In Stammdaten übernehmen' }));

    expect(applicationsApi.promoteCvOverrideToProfile).not.toHaveBeenCalled();
    expect(applicationsApi.saveCvOverride).not.toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('"Weiter: Dokumente & Export" marks the CV step as done and moves on', async () => {
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(baseApplication);
    vi.mocked(applicationsApi.getEffectiveCv).mockResolvedValue(baseCv);
    vi.mocked(applicationsApi.updateApplication).mockResolvedValue({
      ...baseApplication,
      cvReviewedAt: '2024-01-02T00:00:00.000Z',
    });
    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Weiter: Dokumente & Export/ }));

    expect(await screen.findByText('Dokumente-Seite')).toBeInTheDocument();
    expect(applicationsApi.updateApplication).toHaveBeenCalledWith('profile-1', 'application-1', { cvReviewed: true });
  });
});
