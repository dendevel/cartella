import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import type { DocumentBundle } from '@cartella/shared';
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

async function createAttachment(profileId: string) {
  const res = await request(app)
    .post(`/api/profiles/${profileId}/attachments`)
    .attach('file', Buffer.from('%PDF-1.4\n%%EOF\n', 'ascii'), 'zeugnis.pdf');
  return res.body as { id: string };
}

const bundleWithCvAndCoverLetter: DocumentBundle[] = [
  {
    id: 'bundle-1',
    name: 'Vollständige Bewerbung',
    outputFileName: 'bewerbung.pdf',
    sources: [{ kind: 'cv' }, { kind: 'coverLetter' }],
  },
];

describe('PUT /api/profiles/:id/applications/:applicationId/bundles', () => {
  it('replaces application.bundles wholesale and returns it', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundleWithCvAndCoverLetter);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(bundleWithCvAndCoverLetter);

    const getRes = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(getRes.body.bundles).toEqual(bundleWithCvAndCoverLetter);
  });

  it('persists the order of sources within a bundle', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    const attachment = await createAttachment(profile.id);

    const bundles: DocumentBundle[] = [
      {
        id: 'bundle-1',
        name: 'Reihenfolge-Test',
        outputFileName: 'out.pdf',
        sources: [{ kind: 'coverLetter' }, { kind: 'attachment', attachmentId: attachment.id }, { kind: 'cv' }],
      },
    ];

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundles);

    expect(res.status).toBe(200);
    expect(res.body[0].sources).toEqual(bundles[0]!.sources);
  });

  it('allows a source to appear in more than one bundle', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const bundles: DocumentBundle[] = [
      { id: 'bundle-1', name: 'A', outputFileName: 'a.pdf', sources: [{ kind: 'cv' }] },
      { id: 'bundle-2', name: 'B', outputFileName: 'b.pdf', sources: [{ kind: 'cv' }, { kind: 'coverLetter' }] },
    ];

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundles);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(bundles);
  });

  it('allows an empty bundles array (removing all bundles)', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundleWithCvAndCoverLetter);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send([]);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('rejects a bundle referencing an attachment that does not belong to the profile', async () => {
    const profileA = await createProfile();
    const profileB = await createProfile();
    const applicationA = await createApplication(profileA.id);
    const attachmentB = await createAttachment(profileB.id);

    const bundles: DocumentBundle[] = [
      {
        id: 'bundle-1',
        name: 'Fremde Anlage',
        outputFileName: 'out.pdf',
        sources: [{ kind: 'attachment', attachmentId: attachmentB.id }],
      },
    ];

    const res = await request(app)
      .put(`/api/profiles/${profileA.id}/applications/${applicationA.id}/bundles`)
      .send(bundles);

    expect(res.status).toBe(400);
  });

  it('rejects a bundle referencing an attachment id that does not exist at all', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const bundles: DocumentBundle[] = [
      {
        id: 'bundle-1',
        name: 'Unbekannte Anlage',
        outputFileName: 'out.pdf',
        sources: [{ kind: 'attachment', attachmentId: unknownId }],
      },
    ];

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundles);

    expect(res.status).toBe(400);
  });

  it('returns 400 for a malformed body (invalid source kind)', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send([{ id: 'bundle-1', name: 'X', outputFileName: 'x.pdf', sources: [{ kind: 'not-a-real-kind' }] }]);

    expect(res.status).toBe(400);
  });

  it('returns 400 when the body is not an array', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send({ not: 'an array' });

    expect(res.status).toBe(400);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/${unknownId}/bundles`)
      .send(bundleWithCvAndCoverLetter);

    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app)
      .put(`/api/profiles/${unknownId}/applications/${unknownId}/bundles`)
      .send(bundleWithCvAndCoverLetter);

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed application id', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .put(`/api/profiles/${profile.id}/applications/not-a-uuid/bundles`)
      .send(bundleWithCvAndCoverLetter);

    expect(res.status).toBe(400);
  });
});
