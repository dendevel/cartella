// End-to-end smoke test of a packaged build: starts the bundled server with
// the bundled LaTeX and renders real PDFs. Run by CI against the finished
// .app (see .github/workflows/release-apps.yml), usable locally too:
//
//   node scripts/smoke-test.mjs --server dist/server.mjs --layouts <dir> \
//     --frontend <dir> --tex-bin <dir>
//
// Exits non-zero on the first failed check.
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    server: { type: 'string' },
    layouts: { type: 'string' },
    frontend: { type: 'string' },
    'tex-bin': { type: 'string' },
  },
});
for (const name of ['server', 'layouts', 'frontend', 'tex-bin']) {
  if (!args[name]) throw new Error(`--${name} is missing`);
}

const dataDir = await mkdtemp(join(tmpdir(), 'cartella-smoke-'));
process.env.CARTELLA_DATA_DIR = dataDir;
process.env.CARTELLA_LAYOUTS_DIR = resolve(args.layouts);
// Same PATH shape the app sets: bundled TeX first, then a minimal system PATH
// (latexmk needs /usr/bin/perl) -- so a missing TeX package can't be masked
// by a TeX installation elsewhere on the machine.
const systemPath =
  process.platform === 'win32'
    ? [join(process.env.SystemRoot ?? 'C:\\Windows', 'System32'), process.env.SystemRoot ?? 'C:\\Windows']
    : ['/usr/bin', '/bin', '/usr/sbin', '/sbin'];
process.env.PATH = [resolve(args['tex-bin']), ...systemPath].join(delimiter);

const { startServer } = await import(pathToFileURL(resolve(args.server)).href);
const server = await startServer({
  host: '127.0.0.1',
  port: 0,
  frontendDir: resolve(args.frontend),
  restrictHostHeader: true,
});

let failed = false;
async function check(name, fn) {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (err) {
    failed = true;
    console.error(`FAIL ${name}\n     ${err instanceof Error ? err.message : err}`);
  }
}
function assert(condition, message) {
  if (!condition) throw new Error(message);
}
async function json(res) {
  assert(res.ok, `HTTP ${res.status}: ${await res.clone().text()}`);
  return res.json();
}
async function pdf(res) {
  assert(res.ok, `HTTP ${res.status}: ${await res.clone().text()}`);
  const body = Buffer.from(await res.arrayBuffer());
  assert(body.subarray(0, 5).toString() === '%PDF-', 'Response is not a PDF');
  return body;
}

const api = (path, init) => fetch(`${server.url}/api${path}`, init);
const jsonBody = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

// Every section type once, including umlauts, a level-less language and
// LaTeX specials, so each renderer and the German babel/hyphenation run.
const cv = {
  sections: [
    { id: 'p', type: 'personalData', titleDe: 'Persönliche Daten', titleEn: 'Personal', enabled: true, column: 'sidebar',
      showEmail: true, showPhone: true, showLinkedin: true, showXing: true, showGithub: true, showLocation: true },
    { id: 's', type: 'skills', titleDe: 'Kenntnisse', titleEn: 'Skills', enabled: true, column: 'sidebar', groups: [
      { id: 'g1', titleDe: 'Sprachen', titleEn: 'Languages', displayStyle: 'dots', entries: [{ id: 'e1', labelDe: 'C++', labelEn: 'C++', level: 4 }] },
      { id: 'g2', titleDe: 'Werkzeuge', titleEn: 'Tools', displayStyle: 'tags', entries: [{ id: 'e2', labelDe: 'Git & CI', labelEn: 'Git & CI' }] },
      { id: 'g3', titleDe: 'Balken', titleEn: 'Bars', displayStyle: 'bars', entries: [{ id: 'e3', labelDe: 'Rust', labelEn: 'Rust', level: 3 }] },
    ] },
    { id: 'l', type: 'languages', titleDe: 'Sprachen', titleEn: 'Languages', enabled: true, column: 'sidebar', displayStyle: 'dots', entries: [
      { id: 'l1', labelDe: 'Deutsch', labelEn: 'German', level: 5, noteDe: 'C2', noteEn: 'C2' },
      { id: 'l2', labelDe: 'Italienisch', labelEn: 'Italian', noteDe: 'Muttersprache', noteEn: 'Native' },
    ] },
    { id: 'c', type: 'certificates', titleDe: 'Zertifikate', titleEn: 'Certificates', enabled: true, column: 'sidebar',
      entries: [{ id: 'c1', date: '05/2021', titleDe: 'Professional Scrum Master I', titleEn: 'Scrum Master' }] },
    { id: 't', type: 'textBlock', titleDe: 'Kurzinfo', titleEn: 'Summary', enabled: true, column: 'main',
      bodyDe: 'Übergrößenträger & Co. mit 100 % Einsatz: $x_1$ #1 ~ ^ \\ {}.', bodyEn: 'Summary.' },
    { id: 'x', type: 'experience', titleDe: 'Berufserfahrung', titleEn: 'Experience', enabled: true, column: 'main', entries: [
      { id: 'x1', employerDateRange: '09/2016--heute', employer: 'Müller GmbH', positions: [
        { id: 'x2', dateRange: 'seit 2025', roleDe: 'Architekt', roleEn: 'Architect', bulletsDe: ['Führung'], bulletsEn: ['Lead'] },
      ] },
    ] },
    { id: 'a', type: 'academics', titleDe: 'Ausbildung', titleEn: 'Education', enabled: true, column: 'main', degrees: [
      { id: 'a1', dateRange: '2018--2021', institutionDe: 'Hochschule', institutionEn: 'University', degreeDe: 'B.Sc.', degreeEn: 'B.Sc.', grade: '1,5', thesisDe: 'Thema', thesisEn: 'Topic' },
    ] },
    { id: 'u', type: 'customList', titleDe: 'Hobbys', titleEn: 'Hobbies', enabled: true, column: 'main', groups: [
      { id: 'u1', titleDe: 'Sport', titleEn: 'Sports', displayStyle: 'bullets', entries: [{ id: 'u2', labelDe: 'Laufen', labelEn: 'Running' }] },
    ] },
  ],
};

// A real 1x1 PNG, so \includegraphics has to embed it.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABc3UBGAAAAABJRU5ErkJggg==',
  'base64',
);

try {
  await check('Frontend is served', async () => {
    const html = await (await fetch(`${server.url}/profiles/x/cv`)).text();
    assert(html.includes('<div id="root">'), 'index.html missing');
  });

  const profile = await json(await api('/profiles', jsonBody('POST', {
    personalData: { firstName: 'Änne', lastName: 'Smoke', city: 'Köln', email: 'a@example.org', phone: '+49 1', linkedin: 'x', xing: 'y', github: 'z' },
  })));

  await check('Photo upload', async () => {
    const form = new FormData();
    form.append('file', new Blob([png], { type: 'image/png' }), 'me.png');
    await json(await api(`/profiles/${profile.id}/photo`, { method: 'PUT', body: form }));
  });

  for (const language of ['de', 'en']) {
    await check(`CV preview (${language}) with all section types and photo`, async () => {
      const body = await pdf(await api(`/profiles/${profile.id}/cv/preview`, jsonBody('POST', { cv, language })));
      assert(body.includes('/Subtype /Image'), 'Photo not embedded');
    });
  }

  await check('Built-in layout is available', async () => {
    const layouts = await json(await api('/layouts'));
    assert(layouts[0]?.id === 'cartella-classic', `Unexpected layouts: ${layouts.map((l) => l.id).join(', ')}`);
    const problems = await json(await api('/layouts/problems'));
    assert(problems.length === 0, `Layout problems: ${JSON.stringify(problems)}`);
  });

  await check('Export application with cover letter', async () => {
    await json(await api(`/profiles/${profile.id}/cv`, jsonBody('PUT', cv)));
    const application = await json(await api(`/profiles/${profile.id}/applications`, jsonBody('POST', { employer: 'Äcme', position: 'Architekt', language: 'de' })));
    await json(await api(`/profiles/${profile.id}/applications/${application.id}/cover-letter`, jsonBody('PUT', {
      recipientCompany: 'Äcme', subject: 'Bewerbung', salutation: 'Sehr geehrte Damen und Herren,',
      paragraphs: ['Erster Absatz mit Umlauten: äöüß.'], closing: 'Mit freundlichen Grüßen',
    })));
    await pdf(await api(`/profiles/${profile.id}/applications/${application.id}/export`));
  });
} finally {
  await server.close();
  await rm(dataDir, { recursive: true, force: true });
}

if (failed) process.exit(1);
console.log('Smoke test passed.');
