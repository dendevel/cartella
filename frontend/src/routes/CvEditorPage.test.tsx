import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Profile, TextBlockSection } from '@cartella/shared';
import CvEditorPage from './CvEditorPage.js';
import * as profilesApi from '../api/profiles.js';
import * as photoApi from '../api/photo.js';
import * as attachmentsApi from '../api/attachments.js';

/** Minimal fake DataTransfer -- jsdom doesn't implement the real DataTransfer
 * API. `CvSectionsBoard`'s drag-and-drop only ever calls
 * `setData`/`getData` with its own custom MIME type carrying a plain section
 * id, so a tiny in-memory stand-in (same pattern as
 * `DocumentsOverviewPage.test.tsx`, F2) is enough. Passing the *same*
 * instance to both the dragStart and drop events mirrors a real browser
 * using one DataTransfer across a single drag gesture. */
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

function textBlockSection(id: string, titleDe: string, column: 'sidebar' | 'main'): TextBlockSection {
  return {
    id,
    type: 'textBlock',
    titleDe,
    titleEn: titleDe,
    enabled: true,
    column,
    bodyDe: '',
    bodyEn: '',
  };
}

vi.mock('../api/profiles.js');
vi.mock('../api/attachments.js');
vi.mock('../api/photo.js');

const mockProfile: Profile = {
  id: 'profile-1',
  displayName: 'Ada Lovelace',
  personalData: { firstName: 'Ada', lastName: 'Lovelace' },
  baseCv: { sections: [] },
  createdAt: '2024-01-01T00:00:00.000Z',
  updatedAt: '2024-01-01T00:00:00.000Z',
};

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/cv']}>
        <Routes>
          <Route path="/profiles/:id/cv" element={<CvEditorPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('CvEditorPage', () => {
  beforeEach(() => {
    // These tests cover the classic form board; the visual editor has its own.
    window.localStorage.setItem('cartella.cvEditorMode', 'form');
    vi.mocked(photoApi.hasPhoto).mockResolvedValue(false);
    vi.mocked(profilesApi.getProfile).mockResolvedValue(mockProfile);
    vi.mocked(profilesApi.updateCv).mockImplementation(async (_id, cv) => cv);
    vi.mocked(attachmentsApi.listAttachments).mockResolvedValue([]);
  });

  it('seeds one editor per in-scope CvSectionType when baseCv is empty, without touching the backend', async () => {
    renderPage();

    expect(await screen.findByRole('button', { name: 'Speichern' })).toBeInTheDocument();

    for (const legend of ['Persönliche Daten', 'Skills', 'Sprachen', 'Zertifikate', 'Textblock', 'Erfahrung', 'Ausbildung']) {
      // `getByRole('group', ...)` (fieldset+legend) rather than `getByText`,
      // since AddSectionMenu's own type <select> also has an option reading
      // "Textblock", which would otherwise collide.
      expect(screen.getByRole('group', { name: legend })).toBeInTheDocument();
    }

    expect(profilesApi.updateCv).not.toHaveBeenCalled();
  });

  it('reports the default sections as saved once the backend returns them with its own key order', async () => {
    // zod returns objects in schema key order, not in the order the client
    // built them -- the saved copy must still count as "no unsaved changes".
    vi.mocked(profilesApi.updateCv).mockImplementation(async (_id, cv) => ({
      sections: cv.sections.map((section) =>
        Object.fromEntries(Object.entries(section).reverse()) as typeof section,
      ),
    }));
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Ungespeicherte Änderungen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
    expect(screen.queryByText('Ungespeicherte Änderungen')).not.toBeInTheDocument();
  });

  it('reports saved even when the backend drops fields it does not know', async () => {
    // E.g. an older backend whose schema strips new fields: the editor must
    // adopt the stored copy instead of staying "unsaved" forever.
    vi.mocked(profilesApi.updateCv).mockImplementation(async (_id, cv) => ({
      sections: cv.sections.map(({ titleEn: _dropped, ...rest }) => ({ ...rest, titleEn: '' }) as typeof cv.sections[number]),
    }));
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByText('Ungespeicherte Änderungen')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
    expect(screen.queryByText('Ungespeicherte Änderungen')).not.toBeInTheDocument();
  });

  it('does not autosave keystrokes -- only the explicit "Speichern" click persists edits', async () => {
    const user = userEvent.setup();
    renderPage();

    const introBodyDe = await screen.findByLabelText('Text (DE)');
    await user.type(introBodyDe, 'Hallo Welt');

    expect(profilesApi.updateCv).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Speichern' }));

    await waitFor(() => expect(profilesApi.updateCv).toHaveBeenCalledTimes(1));

    const [savedProfileId, savedDoc] = vi.mocked(profilesApi.updateCv).mock.calls[0];
    expect(savedProfileId).toBe('profile-1');
    const textBlock = savedDoc.sections.find((section) => section.type === 'textBlock');
    expect(textBlock && 'bodyDe' in textBlock ? textBlock.bodyDe : undefined).toBe('Hallo Welt');

    expect(await screen.findByText('Gespeichert.')).toBeInTheDocument();
  });

  it('shows existing sections as-is instead of the defaults when baseCv is already populated', async () => {
    vi.mocked(profilesApi.getProfile).mockResolvedValue({
      ...mockProfile,
      baseCv: {
        sections: [
          {
            id: 'sec-1',
            type: 'textBlock',
            titleDe: 'Nur dieser Abschnitt',
            titleEn: 'Only this section',
            enabled: true,
            column: 'main',
            bodyDe: 'Bestehender Inhalt',
            bodyEn: 'Existing content',
          },
        ],
      },
    });

    renderPage();

    expect(await screen.findByDisplayValue('Nur dieser Abschnitt')).toBeInTheDocument();
    expect(screen.queryByText('Persönliche Daten')).not.toBeInTheDocument();
    expect(screen.queryByText('Erfahrung')).not.toBeInTheDocument();
  });

  it('shows a freshly added section immediately and lets it be edited, without saving first (B2)', async () => {
    const user = userEvent.setup();
    vi.mocked(profilesApi.getProfile).mockResolvedValue({
      ...mockProfile,
      baseCv: {
        sections: [
          {
            id: 'sec-1',
            type: 'textBlock',
            titleDe: 'Intro',
            titleEn: 'Intro',
            enabled: true,
            column: 'main',
            bodyDe: '',
            bodyEn: '',
          },
        ],
      },
    });

    renderPage();

    await screen.findByRole('button', { name: 'Speichern' });

    const addSectionMenu = within(screen.getByRole('group', { name: 'Neuen Abschnitt hinzufügen' }));
    await user.type(addSectionMenu.getByLabelText('Titel (DE)'), 'Ehrenamt');
    await user.type(addSectionMenu.getByLabelText('Titel (EN)'), 'Volunteering');
    await user.click(addSectionMenu.getByRole('button', { name: 'Abschnitt hinzufügen' }));

    const newSection = within(screen.getByRole('group', { name: 'Freie Liste' }));
    expect(newSection.getByDisplayValue('Ehrenamt')).toBeInTheDocument();

    // Editable immediately: adding a group inside the new section works
    // without having saved the section itself first.
    await user.click(newSection.getByRole('button', { name: 'Gruppe hinzufügen' }));
    expect(newSection.getByPlaceholderText('Gruppentitel (DE)')).toBeInTheDocument();

    expect(profilesApi.updateCv).not.toHaveBeenCalled();

    // It can also be removed again before ever being saved.
    await user.click(newSection.getByRole('button', { name: 'Abschnitt entfernen' }));
    expect(screen.queryByRole('group', { name: 'Freie Liste' })).not.toBeInTheDocument();
  });

  describe('CvSectionsBoard (B3 -- drag-and-drop reorder/move between columns)', () => {
    beforeEach(() => {
      vi.mocked(profilesApi.getProfile).mockResolvedValue({
        ...mockProfile,
        baseCv: {
          sections: [
            textBlockSection('sec-1', 'A', 'sidebar'),
            textBlockSection('sec-2', 'B', 'sidebar'),
            textBlockSection('sec-3', 'C', 'main'),
          ],
        },
      });
    });

    it('moves a section from the sidebar into the main column, updating column and order, only on explicit save', async () => {
      renderPage();

      const secA = await screen.findByTestId('cv-section-sec-1');
      const secC = await screen.findByTestId('cv-section-sec-3');

      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(within(secA).getByRole('button', { name: /verschieben/ }), { dataTransfer });
      fireEvent.dragOver(secC, { dataTransfer });
      fireEvent.drop(secC, { dataTransfer });

      // No autosave: dragging alone must not call the backend.
      expect(profilesApi.updateCv).not.toHaveBeenCalled();

      await clickSave();

      const [, savedDoc] = vi.mocked(profilesApi.updateCv).mock.calls[0];
      expect(savedDoc.sections.map((s) => s.id)).toEqual(['sec-2', 'sec-1', 'sec-3']);
      expect(savedDoc.sections.find((s) => s.id === 'sec-1')?.column).toBe('main');
      expect(savedDoc.sections.find((s) => s.id === 'sec-2')?.column).toBe('sidebar');
    });

    it('reorders sections within the same column via drag-and-drop, without changing their column', async () => {
      renderPage();

      const secA = await screen.findByTestId('cv-section-sec-1');
      const secB = await screen.findByTestId('cv-section-sec-2');

      // Drag B onto A within the sidebar column -- B should end up first.
      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(within(secB).getByRole('button', { name: /verschieben/ }), { dataTransfer });
      fireEvent.dragOver(secA, { dataTransfer });
      fireEvent.drop(secA, { dataTransfer });

      await clickSave();

      const [, savedDoc] = vi.mocked(profilesApi.updateCv).mock.calls[0];
      expect(savedDoc.sections.map((s) => s.id)).toEqual(['sec-2', 'sec-1', 'sec-3']);
      expect(savedDoc.sections.find((s) => s.id === 'sec-2')?.column).toBe('sidebar');
      expect(savedDoc.sections.find((s) => s.id === 'sec-1')?.column).toBe('sidebar');
    });

    it('moves a section to the end of an empty-space drop on the target column, not just onto another card', async () => {
      renderPage();

      const secA = await screen.findByTestId('cv-section-sec-1');
      const mainColumn = await screen.findByTestId('cv-column-main');

      const dataTransfer = fakeDataTransfer();
      fireEvent.dragStart(within(secA).getByRole('button', { name: /verschieben/ }), { dataTransfer });
      fireEvent.dragOver(mainColumn, { dataTransfer });
      fireEvent.drop(mainColumn, { dataTransfer });

      await clickSave();

      const [, savedDoc] = vi.mocked(profilesApi.updateCv).mock.calls[0];
      // Appended at the very end of the whole array -- guaranteed last
      // within the main column too, since nothing follows it.
      expect(savedDoc.sections.map((s) => s.id)).toEqual(['sec-2', 'sec-3', 'sec-1']);
      expect(savedDoc.sections.find((s) => s.id === 'sec-1')?.column).toBe('main');
    });

    it("appends to the end of the target column when switching via SectionCard's dropdown too, consistent with drag-and-drop", async () => {
      const user = userEvent.setup();
      renderPage();

      const secA = await screen.findByTestId('cv-section-sec-1');
      await user.selectOptions(within(secA).getByLabelText('Spalte'), 'main');

      await clickSave();

      const [, savedDoc] = vi.mocked(profilesApi.updateCv).mock.calls[0];
      // Same placement the equivalent drag-to-empty-space case produces
      // above: appended at the end, not left at its old array index (which
      // would put it ahead of sec-3, already in the main column).
      expect(savedDoc.sections.map((s) => s.id)).toEqual(['sec-2', 'sec-3', 'sec-1']);
      expect(savedDoc.sections.find((s) => s.id === 'sec-1')?.column).toBe('main');
    });

    async function clickSave() {
      fireEvent.click(screen.getByRole('button', { name: 'Speichern' }));
      await waitFor(() => expect(profilesApi.updateCv).toHaveBeenCalledTimes(1));
    }
  });
});
