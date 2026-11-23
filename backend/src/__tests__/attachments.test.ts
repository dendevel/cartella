import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// Own throwaway profile-data directory per test file -- see profiles.test.ts
// for why this must not be shared across test files. attachmentStore nests
// under the same PROFILES_DATA_DIR as profileStore/applicationStore, so
// setting this one env var isolates all three stores at once.
let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UNKNOWN_UUID = '00000000-0000-4000-8000-000000000000';

async function createProfile() {
  const res = await request(app)
    .post('/api/profiles')
    .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
  return res.body as { id: string };
}

/** A minimal-but-genuine PDF buffer: real magic bytes plus enough padding
 * to reach `sizeBytes`, so it passes the content-sniffing check. */
function pdfBuffer(sizeBytes = 1024): Buffer {
  const header = Buffer.from('%PDF-1.4\n%%EOF\n', 'ascii');
  if (sizeBytes <= header.length) return header.subarray(0, sizeBytes);
  return Buffer.concat([header, Buffer.alloc(sizeBytes - header.length, 'a')]);
}

/** Collects a binary response body as a Buffer -- superagent only parses
 * known text/JSON content types by default. */
function bufferParser(res: request.Response, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('POST /api/profiles/:id/attachments', () => {
  it('accepts a genuine PDF upload and never derives storedFileName from the original filename', async () => {
    const profile = await createProfile();

    // Note: the `form-data` package used to build this multipart request
    // already reduces the filename to its basename (path.basename())
    // before the request is even sent, so a raw '../' payload never reaches
    // the server via this path -- see the dedicated
    // "does not let a path-traversal filename escape the attachments
    // directory" test below, which calls createAttachment() directly to
    // verify the actual security property without that client-side
    // sanitization in the way.
    const res = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(), 'evil name with spaces.pdf');

    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
    expect(UUID_REGEX.test(res.body.id)).toBe(true);
    expect(res.body.profileId).toBe(profile.id);
    expect(res.body.fileName).toBe('evil name with spaces.pdf');
    expect(res.body.storedFileName).toBe(`${res.body.id}.pdf`);
    expect(res.body.storedFileName).not.toContain('evil');
    expect(res.body.storedFileName).not.toContain('..');
    expect(res.body.storedFileName).not.toContain(' ');
    expect(res.body.label).toBe('evil name with spaces.pdf');
    expect(res.body.mimeType).toBe('application/pdf');
    expect(res.body.sizeBytes).toBe(pdfBuffer().length);
    expect(res.body.uploadedAt).toBeTypeOf('string');
  });

  it('does not let a path-traversal filename escape the attachments directory', async () => {
    const profile = await createProfile();
    const { createAttachment } = await import('../services/attachmentStore.js');

    const attachment = await createAttachment(profile.id, {
      fileName: '../../etc/evil.pdf',
      label: '../../etc/evil.pdf',
      mimeType: 'application/pdf',
      buffer: pdfBuffer(),
    });

    // fileName is kept verbatim as metadata (never used to build a path)...
    expect(attachment.fileName).toBe('../../etc/evil.pdf');
    // ...while storedFileName is always the server-generated id, regardless
    // of what the client claims the filename is.
    expect(attachment.storedFileName).toBe(`${attachment.id}.pdf`);

    const res = await request(app).get(`/api/profiles/${profile.id}/attachments/${attachment.id}/file`);
    expect(res.status).toBe(200);
  });

  it('uses an explicit label field instead of the filename when provided', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .field('label', 'Arbeitszeugnis Acme GmbH')
      .attach('file', pdfBuffer(), 'zeugnis.pdf');

    expect(res.status).toBe(201);
    expect(res.body.label).toBe('Arbeitszeugnis Acme GmbH');
    expect(res.body.fileName).toBe('zeugnis.pdf');
  });

  it('rejects an upload whose declared content type is not application/pdf', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', Buffer.from('just some text'), {
        filename: 'notes.txt',
        contentType: 'text/plain',
      });

    expect(res.status).toBe(400);
  });

  it('rejects a file with a spoofed application/pdf content type but no PDF magic bytes', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', Buffer.from('this is definitely not a pdf'), {
        filename: 'fake.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(400);
  });

  it('rejects an upload with no file field', async () => {
    const profile = await createProfile();

    const res = await request(app).post(`/api/profiles/${profile.id}/attachments`).field('label', 'x');

    expect(res.status).toBe(400);
  });

  it('rejects an upload larger than the 10 MB limit', async () => {
    const profile = await createProfile();

    const res = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(10 * 1024 * 1024 + 1024), 'big.pdf');

    expect(res.status).toBe(413);
  }, 20000);

  it('returns 404 for an unknown but well-formed profile uuid', async () => {
    const res = await request(app)
      .post(`/api/profiles/${UNKNOWN_UUID}/attachments`)
      .attach('file', pdfBuffer(), 'zeugnis.pdf');

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed profile id', async () => {
    const res = await request(app)
      .post('/api/profiles/not-a-uuid/attachments')
      .attach('file', pdfBuffer(), 'zeugnis.pdf');

    expect(res.status).toBe(400);
  });
});

describe('GET /api/profiles/:id/attachments', () => {
  it('returns an empty list for a profile with no attachments', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/attachments`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('lists previously uploaded attachments', async () => {
    const profile = await createProfile();
    await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(), 'a.pdf');
    await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(), 'b.pdf');

    const res = await request(app).get(`/api/profiles/${profile.id}/attachments`);

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    const fileNames = res.body.map((a: { fileName: string }) => a.fileName).sort();
    expect(fileNames).toEqual(['a.pdf', 'b.pdf']);
  });

  it('does not leak attachments across profiles', async () => {
    const profileA = await createProfile();
    const profileB = await createProfile();
    await request(app)
      .post(`/api/profiles/${profileA.id}/attachments`)
      .attach('file', pdfBuffer(), 'a.pdf');

    const res = await request(app).get(`/api/profiles/${profileB.id}/attachments`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  it('returns 404 for an unknown but well-formed profile uuid', async () => {
    const res = await request(app).get(`/api/profiles/${UNKNOWN_UUID}/attachments`);
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed profile id', async () => {
    const res = await request(app).get('/api/profiles/not-a-uuid/attachments');
    expect(res.status).toBe(400);
  });
});

describe('GET /api/profiles/:id/attachments/:attachmentId/file', () => {
  it('streams back the exact uploaded PDF bytes', async () => {
    const profile = await createProfile();
    const content = pdfBuffer(2048);
    const created = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', content, 'zeugnis.pdf');

    const res = await request(app)
      .get(`/api/profiles/${profile.id}/attachments/${created.body.id}/file`)
      .buffer(true)
      .parse(bufferParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(Buffer.isBuffer(res.body)).toBe(true);
    expect((res.body as Buffer).equals(content)).toBe(true);
  });

  it('returns 404 for an unknown but well-formed attachment uuid', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/attachments/${UNKNOWN_UUID}/file`);

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed attachment id', async () => {
    const profile = await createProfile();

    const res = await request(app).get(`/api/profiles/${profile.id}/attachments/not-a-uuid/file`);

    expect(res.status).toBe(400);
  });

  it('returns 404 when the profile does not exist', async () => {
    const res = await request(app).get(`/api/profiles/${UNKNOWN_UUID}/attachments/${UNKNOWN_UUID}/file`);

    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/profiles/:id/attachments/:attachmentId', () => {
  it('removes an attachment so it no longer appears in the list or is downloadable', async () => {
    const profile = await createProfile();
    const created = await request(app)
      .post(`/api/profiles/${profile.id}/attachments`)
      .attach('file', pdfBuffer(), 'zeugnis.pdf');

    const del = await request(app).delete(`/api/profiles/${profile.id}/attachments/${created.body.id}`);
    expect(del.status).toBe(204);

    const list = await request(app).get(`/api/profiles/${profile.id}/attachments`);
    expect(list.body).toEqual([]);

    const file = await request(app).get(`/api/profiles/${profile.id}/attachments/${created.body.id}/file`);
    expect(file.status).toBe(404);
  });

  it('returns 404 for an unknown but well-formed attachment uuid', async () => {
    const profile = await createProfile();

    const res = await request(app).delete(`/api/profiles/${profile.id}/attachments/${UNKNOWN_UUID}`);

    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed attachment id', async () => {
    const profile = await createProfile();

    const res = await request(app).delete(`/api/profiles/${profile.id}/attachments/not-a-uuid`);

    expect(res.status).toBe(400);
  });
});
