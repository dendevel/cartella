import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// Own throwaway data directory, same isolation pattern as the other API tests.
let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-photo-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(64, 1)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 2)]);

async function createProfile() {
  const res = await request(app)
    .post('/api/profiles')
    .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace' } });
  return res.body as { id: string };
}

describe('/api/profiles/:id/photo', () => {
  it('stores a JPEG, serves it back and deletes it again', async () => {
    const profile = await createProfile();
    const url = `/api/profiles/${profile.id}/photo`;

    expect((await request(app).get(url)).status).toBe(404);

    const upload = await request(app).put(url).attach('file', jpeg, { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(upload.status).toBe(200);
    expect(upload.body).toEqual({ format: 'jpg' });

    const served = await request(app).get(url);
    expect(served.status).toBe(200);
    expect(served.headers['content-type']).toBe('image/jpeg');
    expect(Buffer.compare(served.body as Buffer, jpeg)).toBe(0);

    expect((await request(app).delete(url)).status).toBe(204);
    expect((await request(app).get(url)).status).toBe(404);
    expect((await request(app).delete(url)).status).toBe(404);
  });

  it('replaces a JPEG with a PNG instead of keeping both', async () => {
    const profile = await createProfile();
    const url = `/api/profiles/${profile.id}/photo`;

    await request(app).put(url).attach('file', jpeg, { filename: 'a.jpg', contentType: 'image/jpeg' });
    await request(app).put(url).attach('file', png, { filename: 'b.png', contentType: 'image/png' });

    const files = await readdir(join(testDataDir, profile.id));
    expect(files.filter((f) => f.startsWith('photo.'))).toEqual(['photo.png']);
    expect((await request(app).get(url)).headers['content-type']).toBe('image/png');
  });

  it('rejects non-image content even when it claims to be a JPEG', async () => {
    const profile = await createProfile();
    const res = await request(app)
      .put(`/api/profiles/${profile.id}/photo`)
      .attach('file', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), {
        filename: '../../evil.jpg',
        contentType: 'image/jpeg',
      });
    expect(res.status).toBe(400);
    expect((await request(app).get(`/api/profiles/${profile.id}/photo`)).status).toBe(404);
  });

  it('rejects a photo larger than 5 MB with 413', async () => {
    const profile = await createProfile();
    const big = Buffer.concat([jpeg, Buffer.alloc(5 * 1024 * 1024)]);
    const res = await request(app)
      .put(`/api/profiles/${profile.id}/photo`)
      .attach('file', big, { filename: 'big.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(413);
  });

  it('returns 404 for an unknown profile and 400 for a malformed id', async () => {
    const unknown = await request(app)
      .put('/api/profiles/00000000-0000-4000-8000-000000000000/photo')
      .attach('file', jpeg, { filename: 'me.jpg', contentType: 'image/jpeg' });
    expect(unknown.status).toBe(404);
    expect((await request(app).get('/api/profiles/not-a-uuid/photo')).status).toBe(400);
  });
});

describe('PUT /api/profiles/:id/personal-data', () => {
  it('updates personal data and keeps displayName in sync', async () => {
    const profile = await createProfile();
    const res = await request(app)
      .put(`/api/profiles/${profile.id}/personal-data`)
      .send({ firstName: 'Grace', lastName: 'Hopper', city: 'New York', email: 'grace@example.org' });

    expect(res.status).toBe(200);
    expect(res.body.displayName).toBe('Grace Hopper');
    expect(res.body.personalData).toMatchObject({ firstName: 'Grace', city: 'New York' });

    const reloaded = await request(app).get(`/api/profiles/${profile.id}`);
    expect(reloaded.body.personalData.email).toBe('grace@example.org');
  });

  it('rejects an empty first name', async () => {
    const profile = await createProfile();
    const res = await request(app)
      .put(`/api/profiles/${profile.id}/personal-data`)
      .send({ firstName: ' ', lastName: 'Hopper' });
    expect(res.status).toBe(400);
  });
});
