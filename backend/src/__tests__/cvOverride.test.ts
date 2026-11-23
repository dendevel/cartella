import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CvDocument } from '@cartella/shared';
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

const baseCv: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: true,
      column: 'main',
      bodyDe: 'Basis-Text.',
      bodyEn: 'Base text.',
    },
  ],
};

const overriddenCv: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: true,
      column: 'main',
      bodyDe: 'Angepasster Text für diese Bewerbung.',
      bodyEn: 'Text tailored for this application.',
    },
  ],
};

const unknownId = '00000000-0000-4000-8000-000000000000';

describe('GET /api/profiles/:id/applications/:applicationId/effective-cv', () => {
  it('returns profile.baseCv when no override exists', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/effective-cv`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual(baseCv);
  });

  it('returns cvOverride once one exists', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);

    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/effective-cv`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual(overriddenCv);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/applications/${unknownId}/effective-cv`);

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).get(`/api/profiles/${unknownId}/applications/${unknownId}/effective-cv`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/profiles/:id/applications/:applicationId/cv-override', () => {
  it('creates an independent copy of profile.baseCv and leaves profile.baseCv untouched', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);

    const res = await request(app).post(
      `/api/profiles/${profile.id}/applications/${application.id}/cv-override`,
    );

    expect(res.status).toBe(201);
    expect(res.body).toEqual(baseCv);

    // Mutating the override afterwards must not touch profile.baseCv.
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    const profileRes = await request(app).get(`/api/profiles/${profile.id}`);
    expect(profileRes.body.baseCv).toEqual(baseCv);

    const applicationRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(applicationRes.body.cvOverride).toEqual(overriddenCv);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).post(`/api/profiles/${profile.id}/applications/${unknownId}/cv-override`);

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).post(`/api/profiles/${unknownId}/applications/${unknownId}/cv-override`);

    expect(res.status).toBe(404);
  });
});

describe('PUT /api/profiles/:id/applications/:applicationId/cv-override', () => {
  it('updates an existing override', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);
    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(overriddenCv);

    const applicationRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(applicationRes.body.cvOverride).toEqual(overriddenCv);
  });

  it('returns 404 when no override exists yet', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    expect(res.status).toBe(404);
  });

  it('returns 400 for an invalid CV document', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send({ sections: [{ id: 'x', type: 'notARealType' }] });

    expect(res.status).toBe(400);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${unknownId}/cv-override`)
      .send(overriddenCv);

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/profiles/:id/applications/:applicationId/cv-override', () => {
  it('removes an existing override, falling back to profile.baseCv again', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);
    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    const res = await request(app).delete(
      `/api/profiles/${profile.id}/applications/${application.id}/cv-override`,
    );
    expect(res.status).toBe(204);

    const applicationRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(applicationRes.body.cvOverride).toBeUndefined();

    const effectiveRes = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/effective-cv`,
    );
    expect(effectiveRes.body).toEqual(baseCv);
  });

  it('is idempotent when no override exists', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app).delete(
      `/api/profiles/${profile.id}/applications/${application.id}/cv-override`,
    );

    expect(res.status).toBe(204);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).delete(`/api/profiles/${profile.id}/applications/${unknownId}/cv-override`);

    expect(res.status).toBe(404);
  });
});

describe('POST /api/profiles/:id/applications/:applicationId/cv-override/promote-to-profile', () => {
  it('copies cvOverride into profile.baseCv and then removes the override', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(baseCv);
    const application = await createApplication(profile.id);
    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(overriddenCv);

    const res = await request(app).post(
      `/api/profiles/${profile.id}/applications/${application.id}/cv-override/promote-to-profile`,
    );

    expect(res.status).toBe(200);
    expect(res.body.cvOverride).toBeUndefined();

    const profileRes = await request(app).get(`/api/profiles/${profile.id}`);
    expect(profileRes.body.baseCv).toEqual(overriddenCv);

    const applicationRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(applicationRes.body.cvOverride).toBeUndefined();

    const effectiveRes = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/effective-cv`,
    );
    expect(effectiveRes.body).toEqual(overriddenCv);
  });

  it('returns 404 when there is nothing to promote', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app).post(
      `/api/profiles/${profile.id}/applications/${application.id}/cv-override/promote-to-profile`,
    );

    expect(res.status).toBe(404);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).post(
      `/api/profiles/${profile.id}/applications/${unknownId}/cv-override/promote-to-profile`,
    );

    expect(res.status).toBe(404);
  });
});
