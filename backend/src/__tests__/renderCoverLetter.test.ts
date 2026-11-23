import { describe, expect, it } from 'vitest';
import type { CoverLetter } from '@cartella/shared';
import { renderCoverLetterToPdf } from '../layouts/render.js';
import { fullProfile, minimalProfile, sampleThemeColors } from './fixtures/cvFixtures.js';

// Real `latexmk` compiles -- slow (multiple seconds each), so kept to the
// small, representative set the task calls for: one minimal document (only
// required fields), one exercising every optional field (recipient
// department/street/country, enclosures line, P.S.), including a malicious
// free-text value, and one of those compiled in English. All fine-grained "does this input
// produce this LaTeX" assertions live in buildCoverLetterTex.test.ts
// instead, as pure string tests with no latexmk invocation.

const LATEXMK_TEST_TIMEOUT_MS = 30_000;

const MALICIOUS_COMPANY = 'Acme \\input{/etc/passwd} & Sons {$evil$} #1 100% ~x^y_z GmbH';

function minimalCoverLetter(): CoverLetter {
  return {
    recipientCompany: 'Acme GmbH',
    subject: 'Bewerbung als Softwareentwicklerin',
    salutation: 'Sehr geehrte Damen und Herren,',
    paragraphs: [],
    closing: 'Mit freundlichen Grüßen',
  };
}

function fullCoverLetter(): CoverLetter {
  return {
    recipientCompany: MALICIOUS_COMPANY,
    recipientDepartment: 'Personalabteilung & Recruiting',
    recipientStreet: 'Hauptstraße 1',
    recipientPostalCode: '69120',
    recipientCity: 'Heidelberg',
    recipientCountry: 'Deutschland',
    subject: 'Bewerbung als Software Engineer -- 100% \\Remote',
    salutation: 'Sehr geehrtes Team,',
    paragraphs: [
      'Erster Absatz mit $mathmode$ & Sonderzeichen.',
      'Zweiter Absatz # 2 mit ~Tilde und ^Caret.',
    ],
    closing: 'Mit freundlichen Grüßen',
    enclosuresLine: 'Anlage: Lebenslauf & Zeugnisse',
    ps: 'Ich freue mich auf ein Gespräch % gerne auch telefonisch.',
  };
}

function expectValidPdf(buffer: Buffer) {
  expect(buffer.length).toBeGreaterThan(0);
  expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}

describe('renderCoverLetterToPdf', () => {
  it(
    'compiles a minimal CoverLetter (only required fields) to a valid PDF',
    async () => {
      const pdf = await renderCoverLetterToPdf(
        minimalProfile(),
        minimalCoverLetter(),
        'de',
        'cartella-classic',
        sampleThemeColors(),
      );
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles a CoverLetter exercising every optional field, including malicious free text, to a valid PDF',
    async () => {
      const pdf = await renderCoverLetterToPdf(fullProfile(), fullCoverLetter(), 'de', 'cartella-classic', sampleThemeColors());
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles the same full CoverLetter in English (babel language via the class option)',
    async () => {
      const pdf = await renderCoverLetterToPdf(fullProfile(), fullCoverLetter(), 'en', 'cartella-classic', sampleThemeColors());
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles a custom (non-preset) set of theme colors, overriding the colour slots',
    async () => {
      // Dark sidebar and light header: also exercises the class's
      // readable-text-colour switch.
      const customColors = { header: '#f4f4f4', sidebar: '#334455', accent: '#22cc33', icons: '#778899' };
      const pdf = await renderCoverLetterToPdf(minimalProfile(), minimalCoverLetter(), 'de', 'cartella-classic', customColors);
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'rejects an invalid hex color before ever invoking latexmk',
    async () => {
      const invalidColors = { ...sampleThemeColors(), header: 'not-a-color' };
      await expect(
        renderCoverLetterToPdf(minimalProfile(), minimalCoverLetter(), 'de', 'cartella-classic', invalidColors),
      ).rejects.toThrow(/Invalid hex color/);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );
});
