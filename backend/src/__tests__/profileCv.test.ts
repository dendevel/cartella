import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CvDocument } from '@cartella/shared';
import { app } from '../app.js';

// Own throwaway profile-data directory per test file -- see profiles.test.ts
// for why this must not be shared across test files (flaky tests from a
// previous review).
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

const sampleCv: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: true,
      column: 'main',
      bodyDe: 'Kurzer Text.',
      bodyEn: 'Short text.',
    },
    {
      id: 'sec-2',
      type: 'skills',
      titleDe: 'Fähigkeiten',
      titleEn: 'Skills',
      enabled: true,
      column: 'sidebar',
      groups: [
        {
          id: 'grp-1',
          titleDe: 'Sprachen',
          titleEn: 'Languages',
          displayStyle: 'dots',
          entries: [{ id: 'entry-1', labelDe: 'TypeScript', labelEn: 'TypeScript', level: 4 }],
        },
      ],
    },
  ],
};

describe('GET /api/profiles/:id/cv', () => {
  it('returns the empty baseCv of a freshly created profile', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/cv`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ sections: [] });
  });

  it('returns 404 for an unknown but well-formed uuid', async () => {
    const res = await request(app).get('/api/profiles/00000000-0000-4000-8000-000000000000/cv');
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/profiles/not-a-uuid/cv');
    expect(res.status).toBe(400);
  });
});

describe('PUT /api/profiles/:id/cv', () => {
  it('replaces baseCv and returns the updated document', async () => {
    const profile = await createProfile();

    const putRes = await request(app).put(`/api/profiles/${profile.id}/cv`).send(sampleCv);

    expect(putRes.status).toBe(200);
    expect(putRes.body).toEqual(sampleCv);

    const getRes = await request(app).get(`/api/profiles/${profile.id}/cv`);
    expect(getRes.body).toEqual(sampleCv);

    const profileRes = await request(app).get(`/api/profiles/${profile.id}`);
    expect(profileRes.body.baseCv).toEqual(sampleCv);
    expect(profileRes.body.updatedAt).not.toBe(profileRes.body.createdAt);
  });

  it('returns 404 for an unknown but well-formed uuid', async () => {
    const res = await request(app)
      .put('/api/profiles/00000000-0000-4000-8000-000000000000/cv')
      .send({ sections: [] });
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).put('/api/profiles/not-a-uuid/cv').send({ sections: [] });
    expect(res.status).toBe(400);
  });

  it('returns 400 for a body that is missing sections', async () => {
    const profile = await createProfile();

    const res = await request(app).put(`/api/profiles/${profile.id}/cv`).send({});

    expect(res.status).toBe(400);
  });

  it('returns 400 for a section with an unknown type', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/cv`)
      .send({
        sections: [
          {
            id: 'sec-1',
            type: 'notARealType',
            titleDe: 'x',
            titleEn: 'x',
            enabled: true,
            column: 'main',
          },
        ],
      });

    expect(res.status).toBe(400);
  });

  it('returns 400 for a section that is missing type-specific fields', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/cv`)
      .send({
        sections: [
          {
            id: 'sec-1',
            type: 'textBlock',
            titleDe: 'x',
            titleEn: 'x',
            enabled: true,
            column: 'main',
            // bodyDe/bodyEn missing
          },
        ],
      });

    expect(res.status).toBe(400);
  });
});
