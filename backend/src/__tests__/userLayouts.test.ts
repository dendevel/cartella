import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { renderCoverLetterToPdf, renderCvToPdf } from '../layouts/render.js';
import { isPdfBuffer } from '../utils/pdfValidation.js';
import { fullCv, fullProfile, minimalProfile } from './fixtures/cvFixtures.js';

// User-installed layouts: discovery in the data folder, the zip installer,
// rendering with a third-party (one-column, no cover letter) layout, and the
// TeX sandbox.

const FIXTURE_LAYOUT = join(import.meta.dirname, 'fixtures', 'layouts', 'test-plain');
const LATEXMK_TIMEOUT = 60_000;

let root: string;
let layoutsDir: string;

beforeAll(async () => {
  root = await mkdtemp(join(tmpdir(), 'cartella-layouts-test-'));
  layoutsDir = join(root, 'layouts');
  process.env.USER_LAYOUTS_DIR = layoutsDir;
  process.env.PROFILES_DATA_DIR = join(root, 'profiles');
  process.env.THEMES_DATA_DIR = join(root, 'themes');
});

afterAll(async () => {
  delete process.env.USER_LAYOUTS_DIR;
  await rm(root, { recursive: true, force: true });
});

beforeEach(async () => {
  await rm(layoutsDir, { recursive: true, force: true });
  await mkdir(layoutsDir, { recursive: true });
});

async function fixtureFiles(): Promise<Record<string, Uint8Array>> {
  const files: Record<string, Uint8Array> = {};
  for (const name of await readdir(FIXTURE_LAYOUT)) {
    files[name] = new Uint8Array(await readFile(join(FIXTURE_LAYOUT, name)));
  }
  return files;
}

function upload(zip: Uint8Array) {
  return request(app).post('/api/layouts').attach('file', Buffer.from(zip), 'layout.zip');
}

describe('layout discovery', () => {
  it('lists a layout folder from the data folder after the built-in ones', async () => {
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'test-plain'), { recursive: true });
    const res = await request(app).get('/api/layouts');
    expect(res.body.map((l: { id: string }) => l.id)).toEqual(['cartella-classic', 'test-plain']);
    expect(res.body[1]).toMatchObject({ source: 'user', columns: ['main'], photo: false, coverLetter: false });
  });

  it('reports broken layout folders instead of listing them', async () => {
    await mkdir(join(layoutsDir, 'no-manifest'));
    await mkdir(join(layoutsDir, 'bad-json'));
    await writeFile(join(layoutsDir, 'bad-json', 'layout.json'), '{');
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'wrong-folder'), { recursive: true });
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'cartella-classic'), { recursive: true });
    const manifestPath = join(layoutsDir, 'cartella-classic', 'layout.json');
    const manifest = JSON.parse(await readFile(manifestPath, 'utf-8'));
    await writeFile(manifestPath, JSON.stringify({ ...manifest, id: 'cartella-classic' }));

    const layouts = await request(app).get('/api/layouts');
    expect(layouts.body.map((l: { id: string }) => l.id)).toEqual(['cartella-classic']);
    expect(layouts.body[0].source).toBe('builtIn');

    const problems = (await request(app).get('/api/layouts/problems')).body as { folder: string; message: string }[];
    const byFolder = Object.fromEntries(problems.map((p) => [p.folder, p.message]));
    expect(byFolder['no-manifest']).toMatch(/layout.json is missing/);
    expect(byFolder['bad-json']).toMatch(/not valid JSON/);
    expect(byFolder['wrong-folder']).toMatch(/does not match its folder name/);
    expect(byFolder['cartella-classic']).toMatch(/already exists/);
  });
});

describe('POST /api/layouts (install from zip)', () => {
  it('installs a layout from a zip with the files in a top-level folder', async () => {
    const files = await fixtureFiles();
    const zip = zipSync(Object.fromEntries(Object.entries(files).map(([n, d]) => [`test-plain/${n}`, d])));
    const res = await upload(zip);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({ id: 'test-plain', source: 'user' });
    expect((await readdir(join(layoutsDir, 'test-plain'))).sort()).toEqual(['layout.json', 'test-plain-cv.cls']);
    // No staging leftovers.
    expect(await readdir(layoutsDir)).toEqual(['test-plain']);
  }, LATEXMK_TIMEOUT);

  it('rejects zips with path traversal, a missing class, a broken class or a built-in id', async () => {
    const files = await fixtureFiles();

    const traversal = await upload(zipSync({ ...files, '../evil.cls': strToU8('x') }));
    expect(traversal.status).toBe(422);
    expect(traversal.body.error).toMatch(/Invalid file name/);

    const { 'test-plain-cv.cls': _cls, ...withoutClass } = files;
    const missing = await upload(zipSync(withoutClass));
    expect(missing.status).toBe(422);
    expect(missing.body.error).toMatch(/test-plain-cv.cls is missing/);

    const broken = await upload(zipSync({ ...files, 'test-plain-cv.cls': strToU8('\\ProvidesClass{test-plain-cv}\\LoadClass{article}') }));
    expect(broken.status).toBe(422);
    expect(broken.body.error).toMatch(/could not render the sample CV/);

    const manifest = JSON.parse(Buffer.from(files['layout.json'] as Uint8Array).toString());
    const builtInId = await upload(
      zipSync({
        'layout.json': strToU8(JSON.stringify({ ...manifest, id: 'cartella-classic', documents: { cv: { class: 'test-plain-cv' } } })),
        'test-plain-cv.cls': files['test-plain-cv.cls'] as Uint8Array,
      }),
    );
    expect(builtInId.status).toBe(422);

    expect((await upload(strToU8('not a zip'))).status).toBe(422);
    expect(await readdir(layoutsDir)).toEqual([]);
  }, LATEXMK_TIMEOUT);
});

describe('DELETE /api/layouts/:layoutId', () => {
  it('removes a user layout but never a built-in one', async () => {
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'test-plain'), { recursive: true });
    expect((await request(app).delete('/api/layouts/cartella-classic')).status).toBe(400);
    expect((await request(app).delete('/api/layouts/test-plain')).status).toBe(204);
    expect(await readdir(layoutsDir)).toEqual([]);
    expect((await request(app).delete('/api/layouts/test-plain')).status).toBe(404);
  });

  it('refuses to remove a layout an application uses', async () => {
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'test-plain'), { recursive: true });
    const profile = await request(app).post('/api/profiles').send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
    const created = await request(app)
      .post(`/api/profiles/${profile.body.id}/applications`)
      .send({ employer: 'Acme', position: 'Dev', language: 'de', layout: 'test-plain', theme: 'default' });
    expect(created.status).toBe(201);
    expect((await request(app).delete('/api/layouts/test-plain')).status).toBe(409);
  });
});

describe('rendering with a user layout', () => {
  it('renders a CV with a one-column layout and falls back to the default letter design', async () => {
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'test-plain'), { recursive: true });
    expect(isPdfBuffer(await renderCvToPdf(fullProfile(), fullCv(), 'en', 'test-plain', { accent: '#aa3300' }))).toBe(true);
    const letter = await renderCoverLetterToPdf(
      minimalProfile(),
      { recipientCompany: 'Acme', subject: 'Hi', salutation: 'Hello,', paragraphs: ['Text.'], closing: 'Regards' },
      'en',
      'test-plain',
      { accent: '#aa3300' },
    );
    expect(isPdfBuffer(letter)).toBe(true);
  }, LATEXMK_TIMEOUT);

  it('does not let a layout read files outside the build folder', async () => {
    const secret = join(root, 'secret.txt');
    await writeFile(secret, 'TOP SECRET');
    await cp(FIXTURE_LAYOUT, join(layoutsDir, 'test-plain'), { recursive: true });
    const cls = join(layoutsDir, 'test-plain', 'test-plain-cv.cls');
    await writeFile(cls, (await readFile(cls, 'utf-8')).replace('\\endinput', `\\AtBeginDocument{\\input{${secret}}}\n\\endinput`));
    await expect(renderCvToPdf(minimalProfile(), fullCv(), 'de', 'test-plain', { accent: '#336699' })).rejects.toThrow(
      /latexmk failed/,
    );
  }, LATEXMK_TIMEOUT);
});
