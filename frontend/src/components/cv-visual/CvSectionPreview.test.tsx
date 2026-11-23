import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { PersonalDataSection } from '@cartella/shared';
import CvSectionPreview from './CvSectionPreview.js';

const section: PersonalDataSection = {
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
  showGithub: false,
  showLocation: true,
};

describe('CvSectionPreview – personal data', () => {
  it('shows the FontAwesome icons for social media, matching the PDF', () => {
    const { container } = render(
      <CvSectionPreview
        section={section}
        personalData={{
          firstName: 'Ada',
          lastName: 'Lovelace',
          email: 'ada@example.com',
          linkedin: 'ada-lovelace',
          xing: 'Ada_Lovelace',
          github: 'adalovelace',
        }}
        language="de"
      />,
    );

    expect(screen.getByRole('img', { name: 'linkedin' })).toHaveAttribute('data-icon', 'linkedin');
    expect(screen.getByRole('img', { name: 'xing' })).toHaveAttribute('data-icon', 'xing');
    expect(screen.getByRole('img', { name: 'email' })).toHaveAttribute('data-icon', 'at');
    // GitHub is hidden by its show flag, phone has no value.
    expect(container.querySelector('[data-icon="github"]')).toBeNull();
    expect(screen.queryByRole('img', { name: 'phone' })).toBeNull();
    expect(screen.queryByText('in')).toBeNull();
  });
});

describe('CvSectionPreview – languages', () => {
  it('shows name | CEFR | 4 dots, native languages as text, and nothing for no level', () => {
    render(
      <CvSectionPreview
        section={{
          id: 'lang',
          type: 'languages',
          titleDe: 'Sprachen',
          titleEn: 'Languages',
          enabled: true,
          column: 'sidebar',
          displayStyle: 'dots',
          entries: [
            { id: 'de', labelDe: 'Deutsch', labelEn: 'German', level: 5, noteDe: 'C2', noteEn: 'C2' },
            { id: 'cz', labelDe: 'Italienisch', labelEn: 'Italian', cefr: 'C2', native: true },
            { id: 'fr', labelDe: 'Französisch', labelEn: 'French', cefr: 'B2' },
            { id: 'la', labelDe: 'Latinum', labelEn: 'Latin' },
          ],
        }}
        personalData={{ firstName: 'Ada', lastName: 'Lovelace' }}
        language="de"
      />,
    );

    const row = (name: string) => screen.getByText(name).closest('tr')!;
    expect(row('Deutsch')).toHaveTextContent('C2');
    expect(within(row('Deutsch')).getByLabelText('Stufe 4 von 4')).toBeInTheDocument();
    expect(row('Italienisch')).toHaveTextContent('C2Muttersprache');
    expect(within(row('Italienisch')).queryByLabelText(/Stufe/)).toBeNull();
    expect(within(row('Französisch')).getByLabelText('Stufe 2 von 4')).toBeInTheDocument();
    expect(row('Latinum')).toHaveTextContent(/^Latinum$/);
  });
});
