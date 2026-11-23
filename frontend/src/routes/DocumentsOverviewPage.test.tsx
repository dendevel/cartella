import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application, Attachment, DocumentBundle, DocumentSourcesSummary } from '@cartella/shared';
import DocumentsOverviewPage from './DocumentsOverviewPage.js';
import * as applicationsApi from '../api/applications.js';

vi.mock('../api/applications.js');

const mockAttachment: Attachment = {
  id: 'attachment-1',
  profileId: 'profile-1',
  fileName: 'zeugnis.pdf',
  storedFileName: 'attachment-1.pdf',
  label: 'Arbeitszeugnis Acme GmbH',
  mimeType: 'application/pdf',
  sizeBytes: 1024 * 1024,
  uploadedAt: '2024-01-01T00:00:00.000Z',
};

function mockApplication(bundles: DocumentBundle[] = []): Application {
  return {
    id: 'application-1',
    profileId: 'profile-1',
    employer: 'Acme GmbH',
    position: 'Backend-Entwicklerin',
    language: 'de',
    layout: 'cartella-classic',
    theme: 'classic-grey',
    bundles,
    createdAt: '2024-01-01T00:00:00.000Z',
    updatedAt: '2024-01-01T00:00:00.000Z',
  };
}

function renderPage() {
  // retry: false -- otherwise the "loading fails" test would have to wait
  // out react-query's default retry/backoff before the error state appears.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications/application-1/documents']}>
        <Routes>
          <Route
            path="/profiles/:id/applications/:applicationId/documents"
            element={<DocumentsOverviewPage />}
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

/** Minimal fake DataTransfer -- jsdom doesn't implement the real DataTransfer
 * API, but the component only ever calls `setData`/`getData` with its own
 * custom MIME type, so a tiny in-memory stand-in is enough. Passing the
 * *same* instance to both the dragStart and drop events (as a real browser
 * would use the same DataTransfer across one drag gesture) lets the payload
 * set on dragStart be read back on drop. */
function fakeDataTransfer(): DataTransfer {
  let payload = '';
  return {
    setData: (_type: string, value: string) => {
      payload = value;
    },
    getData: () => payload,
    effectAllowed: 'all',
    dropEffect: 'move',
  } as unknown as DataTransfer;
}

describe('DocumentsOverviewPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(mockApplication());
    vi.mocked(applicationsApi.saveBundles).mockImplementation((_p, _a, bundles) => Promise.resolve(bundles));
    // `../api/applications.js` is auto-mocked (see `vi.mock` above); the two
    // URL builders get real-looking return values so the download calls are
    // assertable below.
    vi.mocked(applicationsApi.downloadExport).mockResolvedValue([]);
    vi.mocked(applicationsApi.defaultExportUrl).mockReturnValue(
      '/api/profiles/profile-1/applications/application-1/export',
    );
    vi.mocked(applicationsApi.bundleExportUrl).mockImplementation(
      (_p, _a, bundleId) => `/api/profiles/profile-1/applications/application-1/bundles/${bundleId}/export`,
    );
  });

  it('downloads the implicit default bundle (F4 MVP)', async () => {
    const summary: DocumentSourcesSummary = {
      cv: { available: true },
      coverLetter: { available: true },
      attachments: [],
    };
    vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Gesamt-PDF herunterladen/ }));
    await waitFor(() =>
      expect(applicationsApi.downloadExport).toHaveBeenCalledWith(
        '/api/profiles/profile-1/applications/application-1/export',
      ),
    );
    expect(applicationsApi.saveBundles).not.toHaveBeenCalled();
  });

  it("downloads a bundle using that bundle's own id", async () => {
    const summary: DocumentSourcesSummary = {
      cv: { available: true },
      coverLetter: { available: true },
      attachments: [],
    };
    vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);
    vi.mocked(applicationsApi.getApplication).mockResolvedValue(
      mockApplication([{ id: 'bundle-1', name: 'Mein Bündel', outputFileName: 'out.pdf', sources: [{ kind: 'cv' }] }]),
    );

    renderPage();

    const bundleCard = await screen.findByTestId('bundle-card-bundle-1');
    fireEvent.click(within(bundleCard).getByRole('button', { name: 'PDF herunterladen' }));
    await waitFor(() =>
      expect(applicationsApi.downloadExport).toHaveBeenCalledWith(
        '/api/profiles/profile-1/applications/application-1/bundles/bundle-1/export',
      ),
    );
    // Nothing changed since loading -- no needless save.
    expect(applicationsApi.saveBundles).not.toHaveBeenCalled();
  });

  it('names the documents the server had to leave out of the PDF', async () => {
    const summary: DocumentSourcesSummary = {
      cv: { available: true },
      coverLetter: { available: true },
      attachments: [mockAttachment],
    };
    vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);
    vi.mocked(applicationsApi.downloadExport).mockResolvedValue([
      { source: { kind: 'attachment', attachmentId: 'attachment-1' }, reason: 'passwordProtected' },
    ]);

    renderPage();

    fireEvent.click(await screen.findByRole('button', { name: /Gesamt-PDF herunterladen/ }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Arbeitszeugnis Acme GmbH');
    expect(alert).toHaveTextContent('Passwort');
  });

  it('shows unavailable states and an empty attachment library', async () => {
    const summary: DocumentSourcesSummary = {
      cv: { available: false },
      coverLetter: { available: false },
      attachments: [],
    };
    vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);

    renderPage();

    expect(applicationsApi.getDocumentSources).toHaveBeenCalledWith('profile-1', 'application-1');
    expect(await screen.findByText('Noch nicht verfügbar (keine aktivierte Sektion mit Inhalt)')).toBeInTheDocument();
    expect(screen.getByText('Noch nicht vorhanden')).toBeInTheDocument();
    expect(screen.getByText('Keine Anlagen im Profil hinterlegt.')).toBeInTheDocument();
  });

  it('shows available states and lists profile attachments', async () => {
    const summary: DocumentSourcesSummary = {
      cv: { available: true },
      coverLetter: { available: true },
      attachments: [mockAttachment],
    };
    vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);

    renderPage();

    // CV, cover letter and the attachment are draggable document cards.
    expect(await screen.findByRole('listitem', { name: 'Lebenslauf' })).toHaveAttribute('draggable', 'true');
    expect(screen.getByRole('listitem', { name: 'Anschreiben' })).toHaveAttribute('draggable', 'true');
    const attachment = screen.getByRole('listitem', { name: 'Arbeitszeugnis Acme GmbH' });
    expect(attachment).toHaveTextContent('PDF · 1 MB');
  });

  it('shows an error message when loading fails', async () => {
    vi.mocked(applicationsApi.getDocumentSources).mockRejectedValue(new Error('kaputt'));

    renderPage();

    expect(await screen.findByText('kaputt')).toBeInTheDocument();
  });

  describe('DocumentsWorkspace (F2 -- drag-and-drop bundles)', () => {
    beforeEach(() => {
      const summary: DocumentSourcesSummary = {
        cv: { available: true },
        coverLetter: { available: true },
        attachments: [mockAttachment],
      };
      vi.mocked(applicationsApi.getDocumentSources).mockResolvedValue(summary);
    });

    it('adds a source to a bundle when it is dragged in', async () => {
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(
        mockApplication([{ id: 'bundle-1', name: 'Mein Bündel', outputFileName: 'out.pdf', sources: [] }]),
      );

      renderPage();

      const cvSource = await screen.findByRole('listitem', { name: 'Lebenslauf' });
      const bundleCard = await screen.findByTestId('bundle-card-bundle-1');
      expect(within(bundleCard).getByText('Dokumente aus der Liste hierher ziehen')).toBeInTheDocument();

      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(cvSource, { dataTransfer });
      fireEvent.dragOver(bundleCard, { dataTransfer });
      fireEvent.drop(bundleCard, { dataTransfer });

      const sourcesList = await screen.findByTestId('bundle-sources-bundle-1');
      expect(within(sourcesList).getByText('Lebenslauf')).toBeInTheDocument();
    });

    it('allows reordering sources within a bundle by dragging', async () => {
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(
        mockApplication([
          {
            id: 'bundle-1',
            name: 'Mein Bündel',
            outputFileName: 'out.pdf',
            sources: [{ kind: 'cv' }, { kind: 'coverLetter' }],
          },
        ]),
      );

      renderPage();

      const sourcesList = await screen.findByTestId('bundle-sources-bundle-1');
      let items = within(sourcesList).getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('Lebenslauf');
      expect(items[1]).toHaveTextContent('Anschreiben');

      // Drag the second item (Anschreiben, index 1) onto the first
      // (Lebenslauf, index 0) -- it should end up first.
      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(items[1] as HTMLElement, { dataTransfer });
      fireEvent.dragOver(items[0] as HTMLElement, { dataTransfer });
      fireEvent.drop(items[0] as HTMLElement, { dataTransfer });

      items = within(sourcesList).getAllByRole('listitem');
      expect(items[0]).toHaveTextContent('Anschreiben');
      expect(items[1]).toHaveTextContent('Lebenslauf');
    });

    it('calls saveBundles with the current state only when Speichern is clicked (no autosave)', async () => {
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(
        mockApplication([{ id: 'bundle-1', name: 'Mein Bündel', outputFileName: 'out.pdf', sources: [] }]),
      );

      renderPage();

      const cvSource = await screen.findByRole('listitem', { name: 'Lebenslauf' });
      const bundleCard = await screen.findByTestId('bundle-card-bundle-1');

      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(cvSource, { dataTransfer });
      fireEvent.dragOver(bundleCard, { dataTransfer });
      fireEvent.drop(bundleCard, { dataTransfer });

      // Dropping a source must not by itself trigger a save.
      expect(applicationsApi.saveBundles).not.toHaveBeenCalled();

      const saveButton = screen.getByRole('button', { name: 'Bündel speichern' });
      fireEvent.click(saveButton);

      await waitFor(() => expect(applicationsApi.saveBundles).toHaveBeenCalledTimes(1));
      expect(applicationsApi.saveBundles).toHaveBeenCalledWith('profile-1', 'application-1', [
        { id: 'bundle-1', name: 'Mein Bündel', outputFileName: 'out.pdf', sources: [{ kind: 'cv' }] },
      ]);
    });

    it('creates a new empty bundle when "Neues Bündel hinzufügen" is clicked, without saving automatically', async () => {
      renderPage();

      await screen.findByText('Dokumente');
      fireEvent.click(screen.getByRole('button', { name: 'Neues Bündel hinzufügen' }));

      expect(await screen.findByPlaceholderText('Name des Bündels')).toBeInTheDocument();
      expect(applicationsApi.saveBundles).not.toHaveBeenCalled();
    });

    it('saves unsaved bundle changes before downloading, so newly added documents are included', async () => {
      vi.mocked(applicationsApi.getApplication).mockResolvedValue(
        mockApplication([{ id: 'bundle-1', name: 'Mein Bündel', outputFileName: 'out.pdf', sources: [{ kind: 'cv' }] }]),
      );

      renderPage();

      const attachmentSource = await screen.findByRole('listitem', { name: 'Arbeitszeugnis Acme GmbH' });
      const bundleCard = await screen.findByTestId('bundle-card-bundle-1');
      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(attachmentSource, { dataTransfer });
      fireEvent.dragOver(bundleCard, { dataTransfer });
      fireEvent.drop(bundleCard, { dataTransfer });

      fireEvent.click(within(bundleCard).getByRole('button', { name: 'PDF herunterladen' }));

      await waitFor(() => expect(applicationsApi.downloadExport).toHaveBeenCalled());
      expect(applicationsApi.saveBundles).toHaveBeenCalledWith('profile-1', 'application-1', [
        {
          id: 'bundle-1',
          name: 'Mein Bündel',
          outputFileName: 'out.pdf',
          sources: [{ kind: 'cv' }, { kind: 'attachment', attachmentId: 'attachment-1' }],
        },
      ]);
      const saveOrder = vi.mocked(applicationsApi.saveBundles).mock.invocationCallOrder[0] ?? 0;
      const downloadOrder = vi.mocked(applicationsApi.downloadExport).mock.invocationCallOrder[0] ?? 0;
      expect(saveOrder).toBeLessThan(downloadOrder);
    });
  });
});
