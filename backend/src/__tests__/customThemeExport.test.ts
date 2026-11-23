import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { minimalCv } from './fixtures/cvFixtures.js';

// E2 end-to-end: an `Application.theme` referencing a *custom* (user-defined,
// freely-chosen hex values, not one of the 7 built-in presets) theme id must
// resolve through the full pipeline -- `layoutRegistry.getThemeDefinition`
// (documentExport.ts) -> `ThemeColors` -> `\definecolor{...}` -- and actually
// compile via `latexmk`, exactly like a built-in theme does. This is
// deliberately a real compile (not a mocked one): the acceptance criterion is
// "a custom theme actually compiles", not just "the right function gets
// called".
const LATEXMK_TEST_TIMEOUT_MS = 30_000;

let testDataDir: string;
let testThemesDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-test-'));
  testThemesDir = await mkdtemp(join(tmpdir(), 'cartella-themes-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
  process.env.THEMES_DATA_DIR = testThemesDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
  await rm(testThemesDir, { recursive: true, force: true });
});

function expectValidPdf(buffer: Buffer) {
  expect(buffer.length).toBeGreaterThan(0);
  expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}

describe('exporting an application whose theme is a custom (non-preset) ThemeDefinition', () => {
  it(
    'compiles a valid PDF using the custom theme\'s own hex colors',
    async () => {
      const customTheme = await request(app)
        .post('/api/layouts/cartella-classic/themes')
        .send({ sourceThemeId: 'sage', labelDe: 'E2E Custom', labelEn: 'E2E Custom' });
      expect(customTheme.status).toBe(201);

      const overwritten = await request(app)
        .put(`/api/layouts/cartella-classic/themes/${customTheme.body.id}`)
        .send({
          header: '#123456',
          sidebar: '#654321',
          accent: '#f0f0f0',
          icons: '#202020',
        });
      expect(overwritten.status).toBe(200);

      const profile = await request(app)
        .post('/api/profiles')
        .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
      await request(app).put(`/api/profiles/${profile.body.id}/cv`).send(minimalCv());

      const application = await request(app)
        .post(`/api/profiles/${profile.body.id}/applications`)
        .send({
          employer: 'Acme GmbH',
          position: 'Backend-Entwicklerin',
          language: 'de',
          layout: 'cartella-classic',
          theme: customTheme.body.id,
        });
      expect(application.status).toBe(201);
      expect(application.body.theme).toBe(customTheme.body.id);

      const res = await request(app)
        .get(`/api/profiles/${profile.body.id}/applications/${application.body.id}/export`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });

      expect(res.status).toBe(200);
      expectValidPdf(res.body as Buffer);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'returns a sanitized 500 (not a crash) when the referenced custom theme was deleted after the application was created',
    async () => {
      const customTheme = await request(app)
        .post('/api/layouts/cartella-classic/themes')
        .send({ sourceThemeId: 'navy', labelDe: 'Wird gelöscht', labelEn: 'Will be deleted' });

      const profile = await request(app)
        .post('/api/profiles')
        .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
      await request(app).put(`/api/profiles/${profile.body.id}/cv`).send(minimalCv());

      const application = await request(app)
        .post(`/api/profiles/${profile.body.id}/applications`)
        .send({
          employer: 'Acme GmbH',
          position: 'Backend-Entwicklerin',
          language: 'de',
          layout: 'cartella-classic',
          theme: customTheme.body.id,
        });
      expect(application.status).toBe(201);

      const deleteRes = await request(app).delete(
        `/api/layouts/cartella-classic/themes/${customTheme.body.id}`,
      );
      expect(deleteRes.status).toBe(204);

      const res = await request(app).get(
        `/api/profiles/${profile.body.id}/applications/${application.body.id}/export`,
      );
      expect(res.status).toBe(500);
      expect(res.body).toEqual({ error: 'Could not generate the document' });
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );
});
