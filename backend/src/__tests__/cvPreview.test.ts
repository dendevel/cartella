import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { isPdfBuffer } from '../utils/pdfValidation.js';

let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-preview-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

// A real (1x1, grey) PNG -- pdflatex has to be able to embed it.
const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABc3UBGAAAAABJRU5ErkJggg==',
  'base64',
);

const cv = {
  sections: [
    {
      id: 's1',
      type: 'languages',
      titleDe: 'Sprachen',
      titleEn: 'Languages',
      enabled: true,
      column: 'main',
      displayStyle: 'dots',
      entries: [{ id: 'e1', labelDe: 'Italienisch', labelEn: 'Italian', noteDe: 'Muttersprache', noteEn: 'Native' }],
    },
  ],
};

function binaryParser(res: request.Response, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

async function createProfile() {
  const res = await request(app)
    .post('/api/profiles')
    .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
  return res.body as { id: string };
}

describe('POST /api/profiles/:id/cv/preview', () => {
  it('renders the posted (unsaved) CV and embeds the uploaded photo', async () => {
    const profile = await createProfile();
    await request(app)
      .put(`/api/profiles/${profile.id}/photo`)
      .attach('file', tinyPng, { filename: 'me.png', contentType: 'image/png' });

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/cv/preview`)
      .send({ cv, language: 'de' })
      .buffer(true)
      .parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    const pdf = res.body as Buffer;
    expect(isPdfBuffer(pdf)).toBe(true);
    expect(pdf.includes('/Subtype /Image')).toBe(true);
  }, 60_000);

  it('rejects an invalid CV and an unknown theme', async () => {
    const profile = await createProfile();
    const url = `/api/profiles/${profile.id}/cv/preview`;
    expect((await request(app).post(url).send({ cv: { sections: [{}] }, language: 'de' })).status).toBe(400);
    expect((await request(app).post(url).send({ cv, language: 'de', theme: 'nope' })).status).toBe(400);
  });

  it('rejects theme colour overrides that are not strict hex colours', async () => {
    const profile = await createProfile();
    const url = `/api/profiles/${profile.id}/cv/preview`;
    const themeColors = {
      header: '#2EB6E1',
      sidebar: '#414B96',
      accent: '#E1592E',
      icons: '}\\input{/etc/passwd}',
    };
    expect((await request(app).post(url).send({ cv, language: 'de', themeColors })).status).toBe(400);
  });
});
