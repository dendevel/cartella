import { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import type { CvSection, LanguagesSection, TextBlockSection } from '@cartella/shared';
import CvVisualEditor from './CvVisualEditor.js';

vi.mock('../../api/attachments.js');
vi.mock('../../api/photo.js');
vi.mock('../../api/profiles.js');

const DND_MIME = 'application/x-cartella-cv-section';

/** jsdom has no DataTransfer; one shared in-memory stand-in per drag
 * gesture, exposing `types` like a real browser does during dragover. */
function fakeDataTransfer(): DataTransfer {
  let payload = '';
  return {
    setData: (_type: string, value: string) => {
      payload = value;
    },
    getData: () => payload,
    types: [DND_MIME],
    effectAllowed: 'all',
    dropEffect: 'move',
  } as unknown as DataTransfer;
}

function textBlock(id: string, titleDe: string, column: 'sidebar' | 'main', bodyDe = ''): TextBlockSection {
  return { id, type: 'textBlock', titleDe, titleEn: `${titleDe} EN`, enabled: true, column, bodyDe, bodyEn: `${bodyDe} EN` };
}

const languages: LanguagesSection = {
  id: 'lang',
  type: 'languages',
  titleDe: 'Sprachen',
  titleEn: 'Languages',
  enabled: true,
  column: 'sidebar',
  displayStyle: 'dots',
  entries: [
    { id: 'l1', labelDe: 'Deutsch', labelEn: 'German', level: 4, noteDe: 'C2', noteEn: 'C2' },
    { id: 'l2', labelDe: 'Italienisch', labelEn: 'Italian', noteDe: 'Muttersprache', noteEn: 'Native' },
  ],
};

function renderEditor(initial: CvSection[], language: 'de' | 'en' = 'de', photoSrc: string | null = null) {
  const onChange = vi.fn();
  function Harness() {
    const [sections, setSections] = useState(initial);
    return (
      <CvVisualEditor
        profileId="profile-1"
        sections={sections}
        onSectionsChange={(next) => {
          onChange(next);
          setSections(next);
        }}
        personalData={{ firstName: 'Ada', lastName: 'Lovelace' }}
        language={language}
        photoSrc={photoSrc}
        onPhotoChanged={() => {}}
      />
    );
  }
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Harness />
    </QueryClientProvider>,
  );
  return { onChange, lastSections: () => onChange.mock.calls.at(-1)?.[0] as CvSection[] };
}

describe('CvVisualEditor', () => {
  it('renders each section in its column, in the selected language, with LaTeX-style dashes', () => {
    renderEditor([languages, textBlock('t1', 'Kurzinfo', 'main', '2018--heute')], 'de');

    const sidebar = screen.getByTestId('cvv-column-sidebar');
    const main = screen.getByTestId('cvv-column-main');
    expect(within(sidebar).getByText('Sprachen')).toBeInTheDocument();
    expect(within(sidebar).getByText('Muttersprache')).toBeInTheDocument();
    expect(within(main).getByText('Kurzinfo')).toBeInTheDocument();
    expect(within(main).getByText('2018–heute')).toBeInTheDocument();
    expect(screen.getByText('Lebenslauf')).toBeInTheDocument();
  });

  it('shows English content when the language is en', () => {
    renderEditor([languages], 'en');
    expect(screen.getByText('Languages')).toBeInTheDocument();
    expect(screen.getByText('Mother Tongue')).toBeInTheDocument();
    expect(screen.getByText('Curriculum Vitae')).toBeInTheDocument();
  });

  it('opens the section editor via ✎ and applies edits live to the preview', async () => {
    const user = userEvent.setup();
    const { lastSections } = renderEditor([textBlock('t1', 'Kurzinfo', 'main')]);

    await user.click(screen.getByRole('button', { name: 'Kurzinfo bearbeiten' }));
    expect(screen.getByRole('heading', { name: 'Bearbeiten: Kurzinfo' })).toBeInTheDocument();

    const titleInput = screen.getByLabelText('Titel (DE)');
    await user.clear(titleInput);
    await user.type(titleInput, 'Profil');

    expect(within(screen.getByTestId('cvv-column-main')).getByText('Profil')).toBeInTheDocument();
    expect(lastSections()[0]).toMatchObject({ id: 't1', titleDe: 'Profil' });
  });

  it('hides and shows a section again via the visibility toggle', async () => {
    const user = userEvent.setup();
    const { lastSections } = renderEditor([textBlock('t1', 'Kurzinfo', 'main')]);

    await user.click(screen.getByRole('button', { name: 'Kurzinfo ausblenden' }));
    expect(lastSections()[0].enabled).toBe(false);
    expect(screen.getByText('ausgeblendet')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kurzinfo einblenden' }));
    expect(lastSections()[0].enabled).toBe(true);
  });

  it('removes a section only after confirmation', async () => {
    const user = userEvent.setup();
    const confirm = vi.spyOn(window, 'confirm');
    const { onChange, lastSections } = renderEditor([textBlock('t1', 'Kurzinfo', 'main'), textBlock('t2', 'Hobbys', 'main')]);

    confirm.mockReturnValueOnce(false);
    await user.click(screen.getByRole('button', { name: 'Hobbys entfernen' }));
    expect(onChange).not.toHaveBeenCalled();

    confirm.mockReturnValueOnce(true);
    await user.click(screen.getByRole('button', { name: 'Hobbys entfernen' }));
    expect(lastSections().map((s) => s.id)).toEqual(['t1']);
    confirm.mockRestore();
  });

  it('drags a section from the sidebar before a main-column section', () => {
    const { lastSections } = renderEditor([
      textBlock('a', 'Alpha', 'sidebar'),
      textBlock('b', 'Beta', 'main'),
      textBlock('c', 'Gamma', 'main'),
    ]);

    const dataTransfer = fakeDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: 'Alpha verschieben' }), { dataTransfer });
    const target = screen.getByTestId('cvv-section-c');
    fireEvent.dragOver(target, { dataTransfer });
    fireEvent.drop(target, { dataTransfer });

    const next = lastSections();
    expect(next.find((s) => s.id === 'a')?.column).toBe('main');
    expect(next.filter((s) => s.column === 'main').map((s) => s.id)).toEqual(['b', 'a', 'c']);
  });

  it('appends a section dropped on empty column space to the end of that column', () => {
    const { lastSections } = renderEditor([textBlock('a', 'Alpha', 'main'), textBlock('b', 'Beta', 'main')]);

    const dataTransfer = fakeDataTransfer();
    fireEvent.dragStart(screen.getByRole('button', { name: 'Alpha verschieben' }), { dataTransfer });
    const sidebar = screen.getByTestId('cvv-column-sidebar');
    fireEvent.dragOver(sidebar, { dataTransfer });
    fireEvent.drop(sidebar, { dataTransfer });

    expect(lastSections().find((s) => s.id === 'a')?.column).toBe('sidebar');
  });

  it('opens the personal data panel from the header', async () => {
    const user = userEvent.setup();
    renderEditor([]);
    await user.click(screen.getByRole('button', { name: /Persönliche Daten & Foto/ }));
    expect(screen.getByRole('heading', { name: 'Persönliche Daten & Foto' })).toBeInTheDocument();
    expect(screen.getByLabelText('Vorname *')).toHaveValue('Ada');
    expect(screen.getByLabelText('Foto auswählen')).toBeInTheDocument();
  });

  it('hides the photo via "Foto anzeigen" and offers to show it again', async () => {
    const user = userEvent.setup();
    const personal: CvSection = {
      id: 'pd',
      type: 'personalData',
      titleDe: 'Persönliche Daten',
      titleEn: 'Personal Data',
      enabled: true,
      column: 'sidebar',
      showEmail: true,
      showPhone: true,
      showLinkedin: true,
      showXing: true,
      showGithub: true,
      showLocation: true,
      showPhoto: false,
    };
    const { onChange } = renderEditor([personal], 'de', '/photo.jpg');

    expect(screen.queryByAltText('Profilfoto')).toBeNull();
    await user.click(screen.getByRole('button', { name: '◉ Foto einblenden' }));
    expect(screen.getByAltText('Profilfoto')).toBeInTheDocument();
    expect(onChange).toHaveBeenLastCalledWith([expect.objectContaining({ id: 'pd', showPhoto: true })]);
  });
});
