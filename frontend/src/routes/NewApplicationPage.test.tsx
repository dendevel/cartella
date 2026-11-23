import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Application, LayoutDefinition } from '@cartella/shared';
import NewApplicationPage from './NewApplicationPage.js';
import * as applicationsApi from '../api/applications.js';
import * as layoutsApi from '../api/layouts.js';

vi.mock('../api/applications.js');
vi.mock('../api/layouts.js');

const mockApplication: Application = {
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

// E1: exercises `LayoutPicker` loading its options from `GET /api/layouts`
// instead of hardcoded values -- deliberately uses theme ids/labels that
// don't match the real registry, so a test relying on hardcoded frontend
// options would fail here.
const mockLayouts: LayoutDefinition[] = [
  {
    id: 'test-layout',
    labelDe: 'Test-Layout',
    labelEn: 'Test Layout',
    version: '1.0.0',
    source: 'builtIn',
    columns: ['sidebar', 'main'],
    photo: true,
    coverLetter: true,
    colorSlots: [{ key: 'header', labelDe: 'Kopfzeile', labelEn: 'Header' }],
    themes: [
      {
        id: 'test-theme-one',
        labelDe: 'Test-Theme Eins',
        labelEn: 'Test Theme One',
        builtIn: true,
        colors: { header: '#111111' },
      },
      {
        id: 'test-theme-two',
        labelDe: 'Test-Theme Zwei',
        labelEn: 'Test Theme Two',
        builtIn: true,
        colors: { header: '#aaaaaa' },
      },
    ],
  },
];

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profiles/profile-1/applications/new']}>
        <Routes>
          <Route path="/profiles/:id/applications/new" element={<NewApplicationPage />} />
          <Route path="/profiles/:id/applications/:applicationId" element={<p>Detailseite der Bewerbung</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('NewApplicationPage', () => {
  beforeEach(() => {
    vi.mocked(applicationsApi.createApplication).mockResolvedValue(mockApplication);
    vi.mocked(layoutsApi.listLayouts).mockResolvedValue(mockLayouts);
  });

  it('requires employer and position before submitting', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: 'Bewerbung anlegen' }));

    expect(await screen.findByText('Arbeitgeber und Position sind erforderlich.')).toBeInTheDocument();
    expect(applicationsApi.createApplication).not.toHaveBeenCalled();
  });

  it('creates an application with employer, position, language and the loaded default layout/theme, then opens its detail page', async () => {
    const user = userEvent.setup();
    renderPage();

    // Wait for LayoutPicker to load its options from GET /api/layouts and
    // auto-select the first one, rather than a hardcoded default.
    await screen.findByRole('option', { name: 'Test-Theme Eins' });

    await user.type(screen.getByLabelText('Arbeitgeber *'), 'Acme GmbH');
    await user.type(screen.getByLabelText('Position *'), 'Backend-Entwicklerin');
    await user.click(screen.getByLabelText('Englisch'));
    await user.click(screen.getByRole('button', { name: 'Bewerbung anlegen' }));

    await waitFor(() => expect(applicationsApi.createApplication).toHaveBeenCalledTimes(1));

    expect(applicationsApi.createApplication).toHaveBeenCalledWith('profile-1', {
      employer: 'Acme GmbH',
      position: 'Backend-Entwicklerin',
      language: 'en',
      layout: 'test-layout',
      theme: 'test-theme-one',
    });

    expect(await screen.findByText('Detailseite der Bewerbung')).toBeInTheDocument();
  });

  // E1: proves the theme dropdown's options and the id actually submitted
  // come from `GET /api/layouts` (via `listLayouts`), not from a hardcoded
  // list in the frontend -- `mockLayouts` above deliberately uses ids/labels
  // that don't exist in the real registry.
  it('loads theme options from GET /api/layouts instead of hardcoding them', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(await screen.findByRole('option', { name: 'Test-Theme Eins' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Test-Theme Zwei' })).toBeInTheDocument();
    expect(layoutsApi.listLayouts).toHaveBeenCalledTimes(1);

    await user.type(screen.getByLabelText('Arbeitgeber *'), 'Acme GmbH');
    await user.type(screen.getByLabelText('Position *'), 'Backend-Entwicklerin');
    await user.selectOptions(screen.getByLabelText('Theme'), 'test-theme-two');
    await user.click(screen.getByRole('button', { name: 'Bewerbung anlegen' }));

    await waitFor(() => expect(applicationsApi.createApplication).toHaveBeenCalledTimes(1));
    expect(applicationsApi.createApplication).toHaveBeenCalledWith(
      'profile-1',
      expect.objectContaining({ layout: 'test-layout', theme: 'test-theme-two' }),
    );
  });
});
