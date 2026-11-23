import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// Each test file gets its own throwaway profile-data directory so parallel
// test files never share state, and so tests never touch the real
// backend/data/profiles. profileStore reads PROFILES_DATA_DIR lazily, so
// setting it here (before any test runs, but after the module graph is
// already imported above) still takes effect.
let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-test-'));
  process.env.PROFILES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

describe('GET /api/profiles (no profiles yet)', () => {
  it('returns an empty list', async () => {
    const res = await request(app).get('/api/profiles');

    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });
});

describe('POST /api/profiles', () => {
  it('creates a profile with an empty baseCv', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: 'Ada', lastName: 'Lovelace', email: 'ada@example.com' } });

    expect(res.status).toBe(201);
    expect(res.body.id).toBeTypeOf('string');
    expect(res.body.displayName).toBe('Ada Lovelace');
    expect(res.body.personalData).toMatchObject({ firstName: 'Ada', lastName: 'Lovelace' });
    expect(res.body.baseCv).toEqual({ sections: [] });
    expect(res.body.createdAt).toBeTypeOf('string');
    expect(res.body.updatedAt).toBeTypeOf('string');
  });

  it('rejects a profile without first/last name', async () => {
    const res = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: '', lastName: '' } });

    expect(res.status).toBe(400);
  });

  it('rejects a profile with missing personalData', async () => {
    const res = await request(app).post('/api/profiles').send({});
    expect(res.status).toBe(400);
  });
});

describe('GET /api/profiles (populated)', () => {
  it('returns a single profile when only one exists', async () => {
    const created = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: 'Alan', lastName: 'Turing' } });

    const res = await request(app).get('/api/profiles');

    expect(res.status).toBe(200);
    expect(res.body).toEqual(expect.arrayContaining([created.body]));
  });

  it('returns all profiles when several exist', async () => {
    const first = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: 'Katherine', lastName: 'Johnson' } });
    const second = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: 'Margaret', lastName: 'Hamilton' } });

    const res = await request(app).get('/api/profiles');

    expect(res.status).toBe(200);
    const ids = res.body.map((p: { id: string }) => p.id);
    expect(ids).toEqual(expect.arrayContaining([first.body.id, second.body.id]));
  });
});

describe('GET /api/profiles/:id', () => {
  it('returns a previously created profile', async () => {
    const created = await request(app)
      .post('/api/profiles')
      .send({ personalData: { firstName: 'Grace', lastName: 'Hopper' } });

    const res = await request(app).get(`/api/profiles/${created.body.id}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual(created.body);
  });

  it('returns 404 for an unknown but well-formed uuid', async () => {
    const res = await request(app).get('/api/profiles/00000000-0000-4000-8000-000000000000');
    expect(res.status).toBe(404);
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/profiles/not-a-uuid');
    expect(res.status).toBe(400);
  });
});
