import { describe, expect, it } from 'vitest';
import { renderCvToPdf } from '../layouts/render.js';
import { fullCv, fullProfile, minimalCv, minimalProfile, sampleThemeColors } from './fixtures/cvFixtures.js';

// Real `latexmk` compiles with the built-in "cartella-classic" layout --
// slow, so kept to a representative set: a minimal CV, one with every
// section type (and malicious free text), the same in English, and custom
// colours. String-level assertions live in buildCvTex.test.ts.

const LATEXMK_TEST_TIMEOUT_MS = 30_000;

function expectValidPdf(buffer: Buffer) {
  expect(buffer.length).toBeGreaterThan(0);
  expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}

describe('renderCvToPdf', () => {
  it(
    'compiles a minimal CvDocument (personalData + textBlock) to a valid PDF',
    async () => {
      const pdf = await renderCvToPdf(minimalProfile(), minimalCv(), 'de', 'cartella-classic', sampleThemeColors());
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles a CvDocument with every section type and entry style, including malicious free text',
    async () => {
      const pdf = await renderCvToPdf(fullProfile(), fullCv(), 'de', 'cartella-classic', sampleThemeColors());
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles the same full CvDocument in English (babel language via the class option)',
    async () => {
      const pdf = await renderCvToPdf(fullProfile(), fullCv(), 'en', 'cartella-classic', sampleThemeColors());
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
      const pdf = await renderCvToPdf(fullProfile(), fullCv(), 'de', 'cartella-classic', customColors);
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'rejects an invalid hex color before ever invoking latexmk',
    async () => {
      const invalidColors = { ...sampleThemeColors(), header: 'not-a-color' };
      await expect(renderCvToPdf(minimalProfile(), minimalCv(), 'de', 'cartella-classic', invalidColors)).rejects.toThrow(
        /Invalid hex color/,
      );
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'ignores personalData.photoPath instead of reading it off disk (no secure upload path exists for it yet)',
    async () => {
      // A path that does not exist. If renderCvToPdf ever copyFile'd it
      // (as it used to), this would fail with ENOENT; succeeding proves the
      // field is never read as a filesystem path.
      const profile = minimalProfile();
      profile.personalData.photoPath = '/nonexistent/path/to/photo.jpg';

      const pdf = await renderCvToPdf(profile, minimalCv(), 'de', 'cartella-classic', sampleThemeColors());
      expectValidPdf(pdf);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );
});
