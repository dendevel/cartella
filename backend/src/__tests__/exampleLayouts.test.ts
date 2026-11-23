import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CoverLetter } from '@cartella/shared';
import { loadLayoutFolder } from '../layouts/registry.js';
import { renderCoverLetterToPdf, renderCvToPdf } from '../layouts/render.js';
import { fullProfile, fullCv } from './fixtures/cvFixtures.js';

// The example layouts in docs/examples/layouts/ are what docs/CREATING-LAYOUTS.md
// tells people to copy, so they must stay valid and compile like any
// installed layout. They are served as user layouts for these tests.

const here = dirname(fileURLToPath(import.meta.url));
const EXAMPLES_DIR = join(here, '..', '..', '..', 'docs', 'examples', 'layouts');
const EXAMPLES = readdirSync(EXAMPLES_DIR, { withFileTypes: true })
  .filter((e) => e.isDirectory())
  .map((e) => e.name);

const LATEXMK_TEST_TIMEOUT_MS = 30_000;

/** Every command and environment of the layout interface v1 (docs/LAYOUTS.md). */
const CV_COMMANDS = [
  'cvsetlabel', 'cvname', 'cvdocumenttitle', 'cvphoto', 'cvswitchcolumn', 'cvsection', 'cvgroup',
  'cvpersonalrow', 'cvcontact', 'cvemployer', 'cvposition', 'cvdegree', 'cvdated', 'cvlevel',
  'cvlanguage', 'cvtag', 'cvinlineitem',
];
const CV_ENVIRONMENTS = [
  'cvbody', 'cvpersonal', 'cvtimeline', 'cvdatedlist', 'cvlevels', 'cvlanguages', 'cvtags', 'cvinline', 'cvbullets',
];
const LETTER_COMMANDS = [
  'cvsetlabel', 'cvname', 'cvdocumenttitle', 'lettersender', 'lettercontact', 'letterrecipient', 'letterplace',
  'lettersubject', 'letterclosing', 'letterenclosures', 'letterps',
];

/** All .cls/.sty source of a layout, for a rough "is it defined" check. */
function layoutSource(dir: string): string {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.cls') || f.endsWith('.sty'))
    .map((f) => readFileSync(join(dir, f), 'utf-8'))
    .join('\n');
}

const coverLetter: CoverLetter = {
  recipientCompany: 'Acme & Sons GmbH',
  recipientDepartment: 'Personalabteilung',
  recipientStreet: 'Hauptstraße 1',
  recipientPostalCode: '12345',
  recipientCity: 'Musterstadt',
  subject: 'Bewerbung als Software Engineer',
  salutation: 'Sehr geehrte Damen und Herren,',
  paragraphs: ['Erster Absatz mit 100% Sonderzeichen & Co.', 'Zweiter Absatz.'],
  closing: 'Mit freundlichen Grüßen',
  enclosuresLine: 'Anlagen: Lebenslauf, Zeugnisse',
  ps: 'Ich freue mich auf Ihre Antwort.',
};

let previousUserLayouts: string | undefined;
beforeAll(() => {
  previousUserLayouts = process.env.USER_LAYOUTS_DIR;
  process.env.USER_LAYOUTS_DIR = EXAMPLES_DIR;
});
afterAll(() => {
  if (previousUserLayouts === undefined) delete process.env.USER_LAYOUTS_DIR;
  else process.env.USER_LAYOUTS_DIR = previousUserLayouts;
});

describe.each(EXAMPLES)('example layout %s', (id) => {
  const dir = join(EXAMPLES_DIR, id);

  it('has a valid manifest whose id matches the folder', async () => {
    const manifest = await loadLayoutFolder(dir, id);
    expect(manifest.id).toBe(id);
  });

  it('defines every command and environment of the layout interface', async () => {
    const manifest = await loadLayoutFolder(dir, id);
    const source = layoutSource(dir);
    const commands = [...CV_COMMANDS, ...(manifest.documents.coverLetter ? LETTER_COMMANDS : [])];
    const environments = [...CV_ENVIRONMENTS, ...(manifest.documents.coverLetter ? ['cvletter'] : [])];
    for (const name of commands) expect(source, `\\${name}`).toMatch(new RegExp(`\\\\newcommand\\{\\\\${name}\\}`));
    for (const name of environments) expect(source, name).toContain(`\\newenvironment{${name}}`);
  });

  it.each(['de', 'en'] as const)(
    'compiles a CV with every section type (%s)',
    async (language) => {
      const manifest = await loadLayoutFolder(dir, id);
      const pdf = await renderCvToPdf(fullProfile(), fullCv(), language, id, manifest.themes[0]!.colors);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'compiles a cover letter with every optional field',
    async () => {
      const manifest = await loadLayoutFolder(dir, id);
      const pdf = await renderCoverLetterToPdf(fullProfile(), coverLetter, 'de', id, manifest.themes[0]!.colors);
      expect(pdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );
});
