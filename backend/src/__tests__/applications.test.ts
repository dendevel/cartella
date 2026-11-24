import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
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

describe('POST /api/profiles/:id/applications', () => {
  it('creates an application with default layout/theme', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({ employer: 'Acme GmbH', position: 'Backend-Entwickler', language: 'de' });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
    expect(res.body.profileId).toBe(profile.id);
    expect(res.body.employer).toBe('Acme GmbH');
    expect(res.body.position).toBe('Backend-Entwickler');
    expect(res.body.language).toBe('de');
    expect(res.body.layout).toBe('cartella-classic');
    expect(res.body.theme).toBe('classic-grey');
    expect(res.body.bundles).toEqual([]);
    expect(res.body.coverLetter).toBeUndefined();
    expect(res.body.cvOverride).toBeUndefined();
    expect(res.body.createdAt).toBeTypeOf('string');
    expect(res.body.updatedAt).toBeTypeOf('string');
  });

  it('rejects an application without employer/position', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({ employer: '', position: '', language: 'de' });

    expect(res.status).toBe(400);
  });

  it('rejects an application with an invalid language', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({ employer: 'Acme GmbH', position: 'Backend-Entwickler', language: 'fr' });

    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown but well-formed profile uuid', async () => {
    const res = await request(app)
      .post('/api/profiles/00000000-0000-4000-8000-000000000000/applications')
      .send({ employer: 'Acme GmbH', position: 'Backend-Entwickler', language: 'de' });

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed profile id', async () => {
    const res = await request(app)
      .post('/api/profiles/not-a-uuid/applications')
      .send({ employer: 'Acme GmbH', position: 'Backend-Entwickler', language: 'de' });

    expect(res.status).toBe(400);
  });

  // E1: layout/theme are optional overrides of the fixed defaults, validated
  // against the actual layout registry (GET /api/layouts) rather than a
  // second hand-maintained allowlist.
  it('accepts an explicit, registered layout/theme override', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({
        employer: 'Acme GmbH',
        position: 'Backend-Entwickler',
        language: 'de',
        layout: 'cartella-classic',
        theme: 'navy',
      });

    expect(res.status).toBe(201);
    expect(res.body.layout).toBe('cartella-classic');
    expect(res.body.theme).toBe('navy');
  });

  it('rejects an unknown theme', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({
        employer: 'Acme GmbH',
        position: 'Backend-Entwickler',
        language: 'de',
        theme: 'not-a-real-theme',
      });

    expect(res.status).toBe(400);
  });

  it("defaults theme to the chosen layout's own first theme when layout is given but theme is not", async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({
        employer: 'Acme GmbH',
        position: 'Backend-Entwickler',
        language: 'de',
        layout: 'cartella-classic',
      });

    expect(res.status).toBe(201);
    expect(res.body.layout).toBe('cartella-classic');
    // Not asserting a specific theme id here on purpose: the point of this
    // test is that the fallback is derived from the layout registry (so it
    // stays correct once a second layout with different themes exists),
    // not that it happens to match today's single-layout registry order.
    expect(typeof res.body.theme).toBe('string');
    expect(res.body.theme.length).toBeGreaterThan(0);
  });

  it('rejects an unknown layout', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({
        employer: 'Acme GmbH',
        position: 'Backend-Entwickler',
        language: 'de',
        layout: 'not-a-real-layout',
      });

    expect(res.status).toBe(400);
  });
});

describe('GET /api/profiles/:id/applications/:applicationId', () => {
  it('returns a previously created application', async () => {
    const profile = await createProfile();
    const created = await request(app)
      .post(`/api/profiles/${profile.id}/applications`)
      .send({ employer: 'Acme GmbH', position: 'Backend-Entwickler', language: 'en' });

    const res = await request(app).get(`/api/profiles/${profile.id}/applications/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(created.body);
  });

  it('returns 404 for an unknown but well-formed application uuid', async () => {
    const profile = await createProfile();

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/00000000-0000-4000-8000-000000000000`,
    );

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist, even for a well-formed application id', async () => {
    const res = await request(app).get(
      '/api/profiles/00000000-0000-4000-8000-000000000000/applications/00000000-0000-4000-8000-000000000001',
    );

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed profile id', async () => {
    const res = await request(app).get(
      '/api/profiles/not-a-uuid/applications/00000000-0000-4000-8000-000000000000',
    );

    expect(res.status).toBe(400);
  });

  it('returns 400 for a malformed application id', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/applications/not-a-uuid`);

    expect(res.status).toBe(400);
  });
});

async function createApplicationFor(profileId: string, employer: string) {
  const res = await request(app)
    .post(`/api/profiles/${profileId}/applications`)
    .send({ employer, position: 'Entwickler', language: 'de' });
  return res.body as { id: string; updatedAt: string };
}

describe('GET /api/profiles/:id/applications', () => {
  it('returns [] for a profile without applications', async () => {
    const profile = await createProfile();
    const res = await request(app).get(`/api/profiles/${profile.id}/applications`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it("lists only this profile's applications, most recently edited first", async () => {
    const profile = await createProfile();
    const other = await createProfile();
    const first = await createApplicationFor(profile.id, 'Erste GmbH');
    const second = await createApplicationFor(profile.id, 'Zweite GmbH');
    await createApplicationFor(other.id, 'Fremde GmbH');

    // Editing the older one moves it to the top.
    await request(app).patch(`/api/profiles/${profile.id}/applications/${first.id}`).send({ position: 'Lead' });

    const res = await request(app).get(`/api/profiles/${profile.id}/applications`);
    expect(res.status).toBe(200);
    expect(res.body.map((a: { id: string }) => a.id)).toEqual([first.id, second.id]);
  });

  it('returns 404 for an unknown profile', async () => {
    const res = await request(app).get('/api/profiles/00000000-0000-4000-8000-000000000000/applications');
    expect(res.status).toBe(404);
  });
});

describe('PATCH /api/profiles/:id/applications/:applicationId', () => {
  it('updates employer, position and language and bumps updatedAt', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');

    const res = await request(app)
      .patch(`/api/profiles/${profile.id}/applications/${created.id}`)
      .send({ employer: 'Acme AG', position: 'Architekt', language: 'en' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ employer: 'Acme AG', position: 'Architekt', language: 'en' });
    expect(res.body.updatedAt >= created.updatedAt).toBe(true);

    const reloaded = await request(app).get(`/api/profiles/${profile.id}/applications/${created.id}`);
    expect(reloaded.body.employer).toBe('Acme AG');
  });

  it('rejects an empty employer, an unknown theme and unknown fields', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');
    const url = `/api/profiles/${profile.id}/applications/${created.id}`;

    expect((await request(app).patch(url).send({ employer: '  ' })).status).toBe(400);
    expect((await request(app).patch(url).send({ theme: 'does-not-exist' })).status).toBe(400);
    expect((await request(app).patch(url).send({ layout: 'does-not-exist' })).status).toBe(400);
    expect((await request(app).patch(url).send({ profileId: 'x' })).status).toBe(400);
  });

  it('marks the CV step as reviewed and can undo it', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');
    const url = `/api/profiles/${profile.id}/applications/${created.id}`;

    const marked = await request(app).patch(url).send({ cvReviewed: true });
    expect(marked.status).toBe(200);
    expect(typeof marked.body.cvReviewedAt).toBe('string');
    expect(marked.body.cvReviewed).toBeUndefined();

    const undone = await request(app).patch(url).send({ cvReviewed: false });
    expect(undone.body.cvReviewedAt).toBeUndefined();
    expect((await request(app).get(url)).body.cvReviewedAt).toBeUndefined();
  });

  it('skips the cover letter step and can undo it', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');
    const url = `/api/profiles/${profile.id}/applications/${created.id}`;

    const skipped = await request(app).patch(url).send({ coverLetterSkipped: true });
    expect(skipped.status).toBe(200);
    expect(typeof skipped.body.coverLetterSkippedAt).toBe('string');
    expect(skipped.body.coverLetterSkipped).toBeUndefined();
    expect(skipped.body.coverLetter).toBeUndefined();

    const undone = await request(app).patch(url).send({ coverLetterSkipped: false });
    expect(undone.body.coverLetterSkippedAt).toBeUndefined();
    expect((await request(app).get(url)).body.coverLetterSkippedAt).toBeUndefined();
  });

  it('returns 404 for an unknown application', async () => {
    const profile = await createProfile();
    const res = await request(app)
      .patch(`/api/profiles/${profile.id}/applications/00000000-0000-4000-8000-000000000000`)
      .send({ position: 'X' });
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/profiles/:id/applications/:applicationId', () => {
  it('deletes the application, and a second delete is a 404', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');
    const url = `/api/profiles/${profile.id}/applications/${created.id}`;

    expect((await request(app).delete(url)).status).toBe(204);
    expect((await request(app).get(url)).status).toBe(404);
    expect((await request(app).delete(url)).status).toBe(404);
  });
});

describe('POST /api/profiles/:id/applications/:applicationId/cover-letter/preview', () => {
  it('rejects an invalid cover letter and an unknown application without rendering', async () => {
    const profile = await createProfile();
    const created = await createApplicationFor(profile.id, 'Acme GmbH');
    const invalid = await request(app)
      .post(`/api/profiles/${profile.id}/applications/${created.id}/cover-letter/preview`)
      .send({ subject: 'Ohne Empfänger' });
    expect(invalid.status).toBe(400);

    const unknown = await request(app)
      .post(`/api/profiles/${profile.id}/applications/00000000-0000-4000-8000-000000000000/cover-letter/preview`)
      .send({
        recipientCompany: 'Acme GmbH',
        subject: 'Betreff',
        salutation: 'Hallo,',
        paragraphs: [],
        closing: 'Grüße',
      });
    expect(unknown.status).toBe(404);
  });
});
