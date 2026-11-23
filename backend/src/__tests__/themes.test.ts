import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// E2: `POST/PUT/DELETE /api/layouts/:layoutId/themes[/...]` -- theme
// duplication/editing/deletion. Own throwaway `THEMES_DATA_DIR` per test
// file (mirrors the `PROFILES_DATA_DIR` convention used throughout this
// directory), since custom themes have nothing to do with any profile.
let testDataDir: string;

beforeAll(async () => {
  testDataDir = await mkdtemp(join(tmpdir(), 'cartella-themes-test-'));
  process.env.THEMES_DATA_DIR = testDataDir;
});

afterAll(async () => {
  await rm(testDataDir, { recursive: true, force: true });
});

const VALID_COLORS = {
  header: '#111111',
  sidebar: '#666666',
  accent: '#555555',
  icons: '#888888',
};

async function getLayoutThemes(): Promise<Array<{ id: string; builtIn: boolean }>> {
  const res = await request(app).get('/api/layouts');
  const layout = (res.body as Array<{ id: string; themes: Array<{ id: string; builtIn: boolean }> }>).find(
    (l) => l.id === 'cartella-classic',
  );
  return layout?.themes ?? [];
}

describe('POST /api/layouts/:layoutId/themes (duplicate)', () => {
  it('forks a built-in theme into a new, editable custom theme with the same colors', async () => {
    const res = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'charcoal-teal', labelDe: 'Mein Dark', labelEn: 'My Dark' });

    expect(res.status).toBe(201);
    expect(res.body.builtIn).toBe(false);
    expect(res.body.labelDe).toBe('Mein Dark');
    expect(res.body.labelEn).toBe('My Dark');
    expect(res.body.id).not.toBe('charcoal-teal');
    expect(typeof res.body.id).toBe('string');

    // Colors are copied from the source theme's *current* built-in values --
    // fetched independently here rather than hardcoded, so this doesn't
    // silently drift if the preset's values in layout.json ever change.
    const themes = await getLayoutThemes();
    const source = (await request(app).get('/api/layouts')).body[0].themes.find(
      (t: { id: string }) => t.id === 'charcoal-teal',
    );
    expect(res.body.colors).toEqual(source.colors);
    expect(themes.some((t) => t.id === res.body.id)).toBe(true);
  });

  it('forks an already-custom theme into a second custom theme', async () => {
    const first = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'sage', labelDe: 'Custom Eins', labelEn: 'Custom One' });
    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: first.body.id, labelDe: 'Custom Zwei', labelEn: 'Custom Two' });

    expect(second.status).toBe(201);
    expect(second.body.builtIn).toBe(false);
    expect(second.body.id).not.toBe(first.body.id);
    expect(second.body.colors).toEqual(first.body.colors);
  });

  it('returns 404 for an unknown sourceThemeId', async () => {
    const res = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'not-a-real-theme', labelDe: 'X', labelEn: 'X' });
    expect(res.status).toBe(404);
  });

  it('returns 404 for an unknown layoutId', async () => {
    const res = await request(app)
      .post('/api/layouts/not-a-real-layout/themes')
      .send({ sourceThemeId: 'charcoal-teal', labelDe: 'X', labelEn: 'X' });
    expect(res.status).toBe(404);
  });

  it('returns 400 when labelDe/labelEn are missing', async () => {
    const res = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'charcoal-teal' });
    expect(res.status).toBe(400);
  });
});

describe('PUT /api/layouts/:layoutId/themes/:themeId (edit)', () => {
  async function createCustomTheme() {
    const res = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'classic-grey', labelDe: 'Editierbar', labelEn: 'Editable' });
    return res.body as { id: string };
  }

  it('overwrites a custom theme\'s colors', async () => {
    const created = await createCustomTheme();

    const res = await request(app)
      .put(`/api/layouts/cartella-classic/themes/${created.id}`)
      .send(VALID_COLORS);

    expect(res.status).toBe(200);
    expect(res.body.colors).toEqual(VALID_COLORS);
    expect(res.body.builtIn).toBe(false);
    expect(res.body.id).toBe(created.id);

    const themes = await getLayoutThemes();
    expect(themes.find((t) => t.id === created.id)).toBeTruthy();
  });

  it('rejects editing a built-in theme with 400', async () => {
    const res = await request(app)
      .put('/api/layouts/cartella-classic/themes/charcoal-teal')
      .send(VALID_COLORS);
    expect(res.status).toBe(400);
  });

  it('rejects an invalid hex color with 400', async () => {
    const created = await createCustomTheme();
    const res = await request(app)
      .put(`/api/layouts/cartella-classic/themes/${created.id}`)
      .send({ ...VALID_COLORS, header: 'not-a-hex-color' });
    expect(res.status).toBe(400);
  });

  it('rejects a payload missing a colour slot with 400', async () => {
    const created = await createCustomTheme();
    const { header: _omit, ...incomplete } = VALID_COLORS;
    const res = await request(app)
      .put(`/api/layouts/cartella-classic/themes/${created.id}`)
      .send(incomplete);
    expect(res.status).toBe(400);
  });

  it('returns 404 for an unknown themeId', async () => {
    const res = await request(app)
      .put('/api/layouts/cartella-classic/themes/00000000-0000-4000-8000-000000000000')
      .send(VALID_COLORS);
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/layouts/:layoutId/themes/:themeId', () => {
  it('deletes a custom theme', async () => {
    const created = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'navy', labelDe: 'Zu löschen', labelEn: 'To delete' });

    const del = await request(app).delete(`/api/layouts/cartella-classic/themes/${created.body.id}`);
    expect(del.status).toBe(204);

    const themes = await getLayoutThemes();
    expect(themes.some((t) => t.id === created.body.id)).toBe(false);
  });

  it('rejects deleting a built-in theme with 400', async () => {
    const res = await request(app).delete('/api/layouts/cartella-classic/themes/black-white');
    expect(res.status).toBe(400);

    const themes = await getLayoutThemes();
    expect(themes.some((t) => t.id === 'black-white')).toBe(true);
  });

  it('returns 404 for an unknown themeId', async () => {
    const res = await request(app).delete(
      '/api/layouts/cartella-classic/themes/00000000-0000-4000-8000-000000000000',
    );
    expect(res.status).toBe(404);
  });
});

describe('GET /api/layouts merges built-in and custom themes', () => {
  it('lists every previously created custom theme alongside the 7 built-ins', async () => {
    const created = await request(app)
      .post('/api/layouts/cartella-classic/themes')
      .send({ sourceThemeId: 'light-airy', labelDe: 'Merge-Test', labelEn: 'Merge Test' });

    const themes = await getLayoutThemes();
    const builtInCount = themes.filter((t) => t.builtIn).length;
    expect(builtInCount).toBe(7);
    expect(themes.some((t) => t.id === created.body.id)).toBe(true);
  });
});
