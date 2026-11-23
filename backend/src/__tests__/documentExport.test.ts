import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { PDFDocument } from '@cantoo/pdf-lib';
import type { CoverLetter, DocumentBundle } from '@cartella/shared';
import { app } from '../app.js';
import { minimalCv } from './fixtures/cvFixtures.js';

// Real `latexmk` compiles are involved for any bundle including `cv`/
// `coverLetter` -- slow (multiple seconds each), so kept to the small,
// representative set the task calls for (see backlog F3/F4): (a) implicit
// bundle, CV only (no cover letter); (b) implicit bundle, CV + cover letter;
// (c) a custom bundle with an attachment + CV (no extra latexmk cost beyond
// the CV itself); plus the 404/422 edge cases, which involve no latexmk
// compile at all. The "latexmk failure doesn't leak a temp path" case lives
// in its own mocked test file (documentExportLatexmkFailure.test.ts) rather
// than here, since reliably forcing a real compile failure has no simple,
// fast trigger.

const LATEXMK_TEST_TIMEOUT_MS = 30_000;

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

async function setBaseCv(profileId: string) {
  const res = await request(app).put(`/api/profiles/${profileId}/cv`).send(minimalCv());
  expect(res.status).toBe(200);
}

function minimalCoverLetter(): CoverLetter {
  return {
    recipientCompany: 'Acme GmbH',
    subject: 'Bewerbung als Backend-Entwicklerin',
    salutation: 'Sehr geehrte Damen und Herren,',
    paragraphs: ['Ein kurzer Absatz.'],
    closing: 'Mit freundlichen Grüßen',
  };
}

async function setCoverLetter(profileId: string, applicationId: string) {
  const res = await request(app)
    .put(`/api/profiles/${profileId}/applications/${applicationId}/cover-letter`)
    .send(minimalCoverLetter());
  expect(res.status).toBe(200);
}

/** A structurally valid, single-page PDF (unlike a bare `%PDF-...%%EOF`
 * placeholder, which passes the upload route's magic-byte check but isn't
 * something `pdf-lib`'s `PDFDocument.load` can actually parse) -- needed so
 * the "merge an attachment into the export" test genuinely exercises the
 * page-copy path instead of silently hitting the "skip unreadable PDF"
 * fallback (covered separately, via the deleted-attachment test below). */
async function validPdfBuffer(): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.addPage();
  return Buffer.from(await doc.save());
}

async function createAttachment(profileId: string) {
  const res = await request(app)
    .post(`/api/profiles/${profileId}/attachments`)
    .attach('file', await validPdfBuffer(), 'zeugnis.pdf');
  return res.body as { id: string };
}

function expectValidPdf(buffer: Buffer) {
  expect(buffer.length).toBeGreaterThan(0);
  expect(buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}

describe('GET /api/profiles/:id/applications/:applicationId/export (implicit default bundle)', () => {
  it(
    'exports the CV alone as a valid PDF when no cover letter exists',
    async () => {
      const profile = await createProfile();
      await setBaseCv(profile.id);
      const application = await createApplication(profile.id);

      const res = await request(app)
        .get(`/api/profiles/${profile.id}/applications/${application.id}/export`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toBe('application/pdf');
      expect(res.headers['content-disposition']).toContain('attachment;');
      expect(res.headers['content-disposition']).toContain('Acme GmbH - Backend-Entwicklerin.pdf');
      expectValidPdf(res.body as Buffer);
    },
    LATEXMK_TEST_TIMEOUT_MS,
  );

  it(
    'exports CV + cover letter merged into a single multi-source PDF',
    async () => {
      const profile = await createProfile();
      await setBaseCv(profile.id);
      const application = await createApplication(profile.id);
      await setCoverLetter(profile.id, application.id);

      const res = await request(app)
        .get(`/api/profiles/${profile.id}/applications/${application.id}/export`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });

      expect(res.status).toBe(200);
      expectValidPdf(res.body as Buffer);
    },
    LATEXMK_TEST_TIMEOUT_MS * 2,
  );

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();
    const res = await request(app).get(`/api/profiles/${profile.id}/applications/${unknownId}/export`);
    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).get(`/api/profiles/${unknownId}/applications/${unknownId}/export`);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/profiles/:id/applications/:applicationId/bundles/:bundleId/export', () => {
  it(
    'exports a custom bundle (attachment + CV) using its own outputFileName',
    async () => {
      const profile = await createProfile();
      await setBaseCv(profile.id);
      const application = await createApplication(profile.id);
      const attachment = await createAttachment(profile.id);

      const bundles: DocumentBundle[] = [
        {
          id: 'bundle-1',
          name: 'Mit Zeugnis',
          outputFileName: 'meine-bewerbung',
          sources: [{ kind: 'attachment', attachmentId: attachment.id }, { kind: 'cv' }],
        },
      ];
      const putRes = await request(app)
        .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
        .send(bundles);
      expect(putRes.status).toBe(200);

      // The CV-alone export's page count is the baseline against which the
      // bundle's "+1 attachment page" is verified below -- this proves the
      // attachment source was actually merged in, not silently skipped (see
      // `validPdfBuffer`'s comment on why a naive placeholder wouldn't have
      // caught that).
      const cvOnlyRes = await request(app)
        .get(`/api/profiles/${profile.id}/applications/${application.id}/export`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });
      expect(cvOnlyRes.status).toBe(200);
      const cvOnlyPageCount = (await PDFDocument.load(cvOnlyRes.body as Buffer)).getPageCount();

      const res = await request(app)
        .get(`/api/profiles/${profile.id}/applications/${application.id}/bundles/bundle-1/export`)
        .buffer(true)
        .parse((response, callback) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => callback(null, Buffer.concat(chunks)));
        });

      expect(res.status).toBe(200);
      // outputFileName had no `.pdf` suffix -- must be appended.
      expect(res.headers['content-disposition']).toContain('meine-bewerbung.pdf');
      expectValidPdf(res.body as Buffer);

      const mergedPageCount = (await PDFDocument.load(res.body as Buffer)).getPageCount();
      expect(mergedPageCount).toBe(cvOnlyPageCount + 1);
    },
    LATEXMK_TEST_TIMEOUT_MS * 2,
  );

  it(
    'still exports successfully when the bundle\'s only attachment reference has since been deleted',
    async () => {
      const profile = await createProfile();
      await setBaseCv(profile.id);
      const application = await createApplication(profile.id);
      const attachment = await createAttachment(profile.id);

      const bundles: DocumentBundle[] = [
        {
          id: 'bundle-1',
          name: 'Dangling',
          outputFileName: 'dangling.pdf',
          sources: [{ kind: 'attachment', attachmentId: attachment.id }, { kind: 'cv' }],
        },
      ];
      await request(app)
        .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
        .send(bundles);

      const deleteRes = await request(app).delete(`/api/profiles/${profile.id}/attachments/${attachment.id}`);
      expect(deleteRes.status).toBe(204);

      const res = await request(app)
        .get(`/api/profiles/${profile.id}/applications/${application.id}/bundles/bundle-1/export`)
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

  it('merges owner-password-encrypted attachments and reports the ones that need an open password', async () => {
    // Fixtures made with pypdf (AES-128): one opens without a password but
    // carries permission flags (typical for certificates/references), one
    // needs a password to open. Plain pdf-lib refused both, so they silently
    // went missing from every bundle.
    const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), 'fixtures', 'pdf');
    const profile = await createProfile();
    const application = await createApplication(profile.id);
    async function upload(file: string) {
      const res = await request(app)
        .post(`/api/profiles/${profile.id}/attachments`)
        .attach('file', await readFile(join(fixtureDir, file)), { filename: file, contentType: 'application/pdf' });
      expect(res.status).toBe(201);
      return res.body as { id: string };
    }
    const ownerOnly = await upload('owner-password-only.pdf');
    const needsPassword = await upload('needs-open-password.pdf');
    const plain = await createAttachment(profile.id);

    const bundles: DocumentBundle[] = [
      {
        id: 'bundle-1',
        name: 'Zeugnisse',
        outputFileName: 'zeugnisse.pdf',
        sources: [
          { kind: 'attachment', attachmentId: ownerOnly.id },
          { kind: 'attachment', attachmentId: needsPassword.id },
          { kind: 'attachment', attachmentId: plain.id },
        ],
      },
    ];
    await request(app).put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`).send(bundles);

    const res = await request(app)
      .get(`/api/profiles/${profile.id}/applications/${application.id}/bundles/bundle-1/export`)
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expectValidPdf(res.body as Buffer);
    expect((await PDFDocument.load(res.body as Buffer)).getPageCount()).toBe(2);
    expect(JSON.parse(res.headers['x-cartella-skipped-sources'] as string)).toEqual([
      { source: { kind: 'attachment', attachmentId: needsPassword.id }, reason: 'passwordProtected' },
    ]);

    // The export step of the application counts as done now.
    const reloaded = await request(app).get(`/api/profiles/${profile.id}/applications/${application.id}`);
    expect(typeof reloaded.body.exportedAt).toBe('string');
  });

  it('returns 422 when every source in the bundle is unresolvable (empty export)', async () => {
    const profile = await createProfile();
    await setBaseCv(profile.id);
    const application = await createApplication(profile.id);

    const bundles: DocumentBundle[] = [
      {
        id: 'bundle-empty',
        name: 'Nur Anschreiben, keins vorhanden',
        outputFileName: 'leer.pdf',
        sources: [{ kind: 'coverLetter' }],
      },
    ];
    await request(app)
      .put(`/api/profiles/${profile.id}/applications/${application.id}/bundles`)
      .send(bundles);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/bundles/bundle-empty/export`,
    );
    expect(res.status).toBe(422);
  });

  it('returns 404 when the bundle id does not exist on the application', async () => {
    const profile = await createProfile();
    const application = await createApplication(profile.id);

    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${application.id}/bundles/no-such-bundle/export`,
    );
    expect(res.status).toBe(404);
  });

  it('returns 404 when the application does not exist', async () => {
    const profile = await createProfile();
    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/${unknownId}/bundles/bundle-1/export`,
    );
    expect(res.status).toBe(404);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).get(
      `/api/profiles/${unknownId}/applications/${unknownId}/bundles/bundle-1/export`,
    );
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed application id', async () => {
    const profile = await createProfile();
    const res = await request(app).get(
      `/api/profiles/${profile.id}/applications/not-a-uuid/bundles/bundle-1/export`,
    );
    expect(res.status).toBe(400);
  });
});
