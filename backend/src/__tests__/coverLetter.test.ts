import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CoverLetter } from '@cartella/shared';
import { app } from '../app.js';

// Own throwaway profile-data directory per test file -- see profiles.test.ts
// for why this must not be shared across test files (flaky tests from a
// previous review). applicationStore nests under the same PROFILES_DATA_DIR
// as profileStore, so setting this one env var isolates both.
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

const sampleCoverLetter: CoverLetter = {
  recipientCompany: 'Acme GmbH',
  recipientCity: 'Berlin',
  subject: 'Bewerbung als Backend-Entwicklerin',
  salutation: 'Sehr geehrte Damen und Herren,',
  paragraphs: ['Erster Absatz.', 'Zweiter Absatz.'],
  closing: 'Mit freundlichen Grüßen',
};

describe('PUT /api/profiles/:id/applications/:applicationId/cover-letter', () => {
  it('creates a cover letter and returns it', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send(sampleCoverLetter);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(sampleCoverLetter);

    const getRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(getRes.body.coverLetter).toEqual(sampleCoverLetter);
    expect(getRes.body.updatedAt).not.toBe(getRes.body.createdAt);
  });

  it('overwrites an existing cover letter', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send(sampleCoverLetter);

    const secondCoverLetter: CoverLetter = { ...sampleCoverLetter, subject: 'Aktualisierter Betreff' };
    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send(secondCoverLetter);

    expect(res.status).toBe(200);
    expect(res.body.subject).toBe('Aktualisierter Betreff');
  });

  it('accepts an empty paragraphs array', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send({ ...sampleCoverLetter, paragraphs: [] });

    expect(res.status).toBe(200);
    expect(res.body.paragraphs).toEqual([]);
  });

  it('rejects a cover letter missing required fields', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send({ ...sampleCoverLetter, recipientCompany: '' });

    expect(res.status).toBe(400);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/00000000-0000-4000-8000-000000000000/cover-letter`)
      .send(sampleCoverLetter);

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app)
      .put(
        '/api/profiles/00000000-0000-4000-8000-000000000000/applications/00000000-0000-4000-8000-000000000001/cover-letter',
      )
      .send(sampleCoverLetter);

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed application id', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/not-a-uuid/cover-letter`)
      .send(sampleCoverLetter);

    expect(res.status).toBe(400);
  });
});

describe('DELETE /api/profiles/:id/applications/:applicationId/cover-letter', () => {
  it('removes an existing cover letter, leaving the application otherwise functional', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send(sampleCoverLetter);

    const res = await request(app).delete(
      `/api/profiles/${profile.id}/applications/${application.id}/cover-letter`,
    );
    expect(res.status).toBe(204);

    const getRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.coverLetter).toBeUndefined();
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).delete(
      `/api/profiles/${profile.id}/applications/00000000-0000-4000-8000-000000000000/cover-letter`,
    );

    expect(res.status).toBe(404);
  });
});
