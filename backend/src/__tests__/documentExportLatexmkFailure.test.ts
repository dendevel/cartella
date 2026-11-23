import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// F4's acceptance criterion: a `latexmk` compile failure (see the comments on
// `renderCvToPdf`/`renderCoverLetterToPdf` in layouts/render.ts) has
// an error message containing the internal, absolute temp-directory path --
// that must never reach a client, only the export route's own
// `console.error`. There is no simple, fast way to force a *real* latexmk
// failure (an invalid theme is already rejected before latexmk ever runs --
// see renderCv.test.ts), so this test mocks `renderCvToPdf` to simulate one,
// rather than relying on code review alone to guard this path.

// `vi.mock` factories are hoisted above the whole module, including any
// top-level `const` -- `vi.hoisted` is the documented way to share a value
// between the factory and the rest of the test file despite that.
const { FAKE_TMP_PATH } = vi.hoisted(() => ({
  FAKE_TMP_PATH: '/tmp/cartella-cv-abcdefg1234/main.log',
}));

vi.mock('../layouts/render.js', () => ({
  renderCoverLetterToPdf: vi.fn(),
  renderCvToPdf: vi
    .fn()
    .mockRejectedValue(
      new Error(`latexmk failed to compile the CV:\n! Undefined control sequence. See ${FAKE_TMP_PATH} for details.`),
    ),
}));

let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

async function createProfile() {
  const res = await request(app)
    .post('/api/profiles')
    .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
  return res.body as { id: string };
}

async function createApplication(profileId: string) {
  const res = await request(app)
    .post(`/api/profiles/${profileId}/applications`)
    .send({ employer: 'Acme GmbH', position: 'Backend-Entwicklerin', language: 'de' });
  return res.body as { id: string };
}

describe('GET .../export sanitizes latexmk compile failures', () => {
  it('responds with a generic 500 message and never leaks the raw temp-directory path', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const profile = await createProfile();
      const application = await createApplication(profile.id);

      const res = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}/export`);

      expect(res.status).toBe(500);
      const body = JSON.stringify(res.body);
      expect(body).not.toContain(FAKE_TMP_PATH);
      expect(body).not.toContain('/tmp/');
      expect(body).not.toMatch(/latexmk/i);
      expect(res.body).toEqual({ error: 'Could not generate the document' });

      // The detailed error must still have been logged server-side.
      expect(consoleErrorSpy).toHaveBeenCalled();
      const loggedArgs = consoleErrorSpy.mock.calls.flat().map(String).join(' ');
      expect(loggedArgs).toContain(FAKE_TMP_PATH);
    } finally {
      consoleErrorSpy.mockRestore();
    }
  });
});
