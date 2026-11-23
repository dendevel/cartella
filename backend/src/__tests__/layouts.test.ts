import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';

// `GET /api/layouts` is what the frontend's layout picker and theme editor
// read; the built-in "cartella-classic" layout comes first.
describe('GET /api/layouts', () => {
  it('lists the built-in layout with its colour slots and 7 built-in themes', async () => {
    const res = await request(app).get('/api/layouts');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    const layout = res.body[0];
    expect(layout).toMatchObject({
      id: 'cartella-classic',
      labelDe: 'Cartella Klassisch',
      labelEn: 'Cartella Classic',
      source: 'builtIn',
      columns: ['sidebar', 'main'],
      photo: true,
      coverLetter: true,
      license: 'AGPL-3.0-or-later',
    });
    expect(layout.colorSlots.map((s: { key: string }) => s.key)).toEqual(['header', 'sidebar', 'accent', 'icons']);
    expect(layout.themes.map((t: { id: string }) => t.id)).toEqual([
      'classic-grey',
      'charcoal-teal',
      'sage',
      'black-white',
      'navy',
      'light-airy',
      'no-sidebar',
    ]);
    for (const theme of layout.themes) {
      expect(theme.builtIn).toBe(true);
      expect(theme.labelDe.length).toBeGreaterThan(0);
      expect(theme.labelEn.length).toBeGreaterThan(0);
      for (const slot of ['header', 'sidebar', 'accent', 'icons']) {
        expect(theme.colors[slot]).toMatch(/^#[0-9A-Fa-f]{6}$/);
      }
    }
  });

  it('reports no problems for the built-in layouts', async () => {
    const res = await request(app).get('/api/layouts/problems');
    expect(res.status).toBe(200);
    expect(res.body.filter((p: { source: string }) => p.source === 'builtIn')).toEqual([]);
  });
});
