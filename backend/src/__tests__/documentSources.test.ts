import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { CvDocument } from '@cartella/shared';
import { app } from '../app.js';

// Own throwaway profile-data directory per test file -- see profiles.test.ts
// for why this must not be shared across test files. This route reads from
// profileStore, applicationStore and attachmentStore, all nested under the
// same PROFILES_DATA_DIR, so setting this one env var isolates all three.
let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

const unknownId = '00000000-0000-4000-8000-000000000000';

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

function pdfBuffer(): Buffer {
  return Buffer.from('%PDF-1.4\n%%EOF\n', 'ascii');
}

const cvWithEnabledSection: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: true,
      column: 'main',
      bodyDe: 'Text.',
      bodyEn: 'Text.',
    },
  ],
};

const cvWithOnlyDisabledSections: CvDocument = {
  sections: [
    {
      id: 'sec-1',
      type: 'textBlock',
      titleDe: 'Profil',
      titleEn: 'Profile',
      enabled: false,
      column: 'main',
      bodyDe: 'Text.',
      bodyEn: 'Text.',
    },
  ],
};

describe('GET /api/profiles/:id/applications/:applicationId/documents/sources', () => {
  it('reports cv unavailable and coverLetter unavailable for a freshly created application', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      cv: { available: false },
      coverLetter: { available: false },
      attachments: [],
    });
  });

  it('reports cv available once profile.baseCv has at least one enabled section', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(cvWithEnabledSection);
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.cv).toEqual({ available: true });
  });

  it('reports cv unavailable when every section is disabled', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(cvWithOnlyDisabledSections);
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.cv).toEqual({ available: false });
  });

  it('reports cv unavailable when the only enabled section has no actual content', async () => {
    const profile = await createProfile();
    const emptyButEnabled: CvDocument = {
      sections: [
        {
          id: 'sec-1',
          type: 'textBlock',
          titleDe: 'Profil',
          titleEn: 'Profile',
          enabled: true,
          column: 'main',
          bodyDe: '',
          bodyEn: '',
        },
      ],
    };
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(emptyButEnabled);
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.cv).toEqual({ available: false });
  });

  it('reflects the application-specific cvOverride, not profile.baseCv, once one exists', async () => {
    const profile = await createProfile();
    await request(app).put(`/api/profiles/${profile.id}/cv`).send(cvWithOnlyDisabledSections);
    const application = await createApplication(profile.id);
    await request(app).post(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cv-override`)
      .send(cvWithEnabledSection);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.cv).toEqual({ available: true });
  });

  it('reports coverLetter available once one has been saved', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/cover-letter`)
      .send({
        recipientCompany: 'Acme GmbH',
        subject: 'Bewerbung',
        salutation: 'Sehr geehrte Damen und Herren,',
        paragraphs: ['Text.'],
        closing: 'Mit freundlichen Grüßen',
      });

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.coverLetter).toEqual({ available: true });
  });

  it('lists all profile attachments, regardless of the application', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(), 'zeugnis.pdf');

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.attachments).toHaveLength(1);
    expect(res.body.attachments[0].fileName).toBe('zeugnis.pdf');
  });

  it('does not leak another profile\'s attachments', async () => {
    const profileA = await createProfile();
    const profileB = await createProfile();
    const applicationA = await createApplication(profileA.id);
    await request(app)
      .post(`/api/profiles/${profileB.id}/attachments`)
      .attach('file', pdfBuffer(), 'other.pdf');

    const res = await request(app).get(
      `/api/profiles/${profileA.id}/applications/${applicationA.id}/documents/sources`,
    );

    expect(res.status).toBe(200);
    expect(res.body.attachments).toEqual([]);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${unknownId}/documents/sources`,
    );

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).get(
      `/api/profiles/${unknownId}/applications/${unknownId}/documents/sources`,
    );

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed application id', async () => {
    const profile = await createProfile();

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/not-a-uuid/documents/sources`,
    );

    expect(res.status).toBe(400);
  });
});
