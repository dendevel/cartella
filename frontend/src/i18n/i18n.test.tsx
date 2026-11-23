import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import AppearancePage from '../routes/AppearancePage.js';
import { de } from './de.js';
import { en } from './en.js';
import { currentLanguage, readLanguageSetting, saveLanguageSetting, systemLanguage, translate } from './index.js';
import { localizeServerError } from './serverErrors.js';

function setBrowserLanguages(languages: string[]) {
  Object.defineProperty(window.navigator, 'languages', { value: languages, configurable: true });
}

afterEach(() => {
  saveLanguageSetting('system');
  setBrowserLanguages(['de-DE']);
});

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe('UI texts', () => {
  it('has an English text for every German key, with the same placeholders', () => {
    for (const key of Object.keys(de) as Array<keyof typeof de>) {
      expect(en[key], key).toBeTruthy();
      expect(placeholders(en[key]), key).toEqual(placeholders(de[key]));
    }
  });

  it('fills placeholders', () => {
    expect(translate('en', 'common.moveItem', { name: 'Rust' })).toBe('Move Rust');
    expect(translate('de', 'common.moveItem', { name: 'Rust' })).toBe('Rust verschieben');
  });
});

describe('server errors', () => {
  it('shows the backend’s messages in the UI language', () => {
    expect(localizeServerError('Only PDF files are accepted')).toBe('Nur PDF-Dateien werden akzeptiert');
    expect(localizeServerError('The file exceeds the maximum size of 10 MB')).toBe(
      'Datei überschreitet die maximale Größe von 10 MB',
    );
    saveLanguageSetting('en');
    expect(localizeServerError('Only PDF files are accepted')).toBe('Only PDF files are accepted');
    expect(localizeServerError('The file exceeds the maximum size of 10 MB')).toBe(
      'The file exceeds the maximum size of 10 MB',
    );
    expect(localizeServerError('Profile not found')).toBe('Profile not found');
  });
});

describe('UI language', () => {
  it('follows the browser: German, English, otherwise German', () => {
    setBrowserLanguages(['en-GB', 'de']);
    expect(systemLanguage()).toBe('en');
    setBrowserLanguages(['fr-FR', 'de-AT']);
    expect(systemLanguage()).toBe('de');
    setBrowserLanguages(['fr-FR']);
    expect(systemLanguage()).toBe('de');
  });

  it('an explicit choice wins over the browser language and is stored', () => {
    setBrowserLanguages(['en-US']);
    saveLanguageSetting('de');
    expect(readLanguageSetting()).toBe('de');
    expect(currentLanguage()).toBe('de');
    expect(document.documentElement.lang).toBe('de');
    saveLanguageSetting('system');
    expect(currentLanguage()).toBe('en');
  });

  it('switches the UI from the Darstellung page without a reload', async () => {
    render(
      <MemoryRouter>
        <AppearancePage />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'Darstellung' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Appearance' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe('en');

    await userEvent.click(screen.getByRole('button', { name: 'Deutsch' }));
    expect(screen.getByRole('heading', { level: 2, name: 'Darstellung' })).toBeInTheDocument();
  });
});
