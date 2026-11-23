import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../app.js';
import { isPdfBuffer } from '../utils/pdfValidation.js';

function binaryParser(res: request.Response, callback: (err: Error | null, body: Buffer) => void) {
  const chunks: Buffer[] = [];
  res.on('data', (chunk: Buffer) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('POST /api/layouts/:layoutId/preview', () => {
  it('renders the sample CV as a PDF', async () => {
    const res = await request(app)
      .post('/api/layouts/cartella-classic/preview')
      .send({ language: 'de', theme: 'sage' })
      .buffer(true)
      .parse(binaryParser);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(isPdfBuffer(res.body as Buffer)).toBe(true);
  }, 60_000);

  it('rejects unknown layouts/themes, non-hex colours and colours that do not match the slots', async () => {
    expect((await request(app).post('/api/layouts/nope/preview').send({ language: 'de' })).status).toBe(400);
    expect(
      (await request(app).post('/api/layouts/cartella-classic/preview').send({ language: 'de', theme: 'nope' })).status,
    ).toBe(400);
    const nonHex = await request(app)
      .post('/api/layouts/cartella-classic/preview')
      .send({ language: 'de', themeColors: { header: 'red' } });
    expect(nonHex.status).toBe(400);
    const wrongSlots = await request(app)
      .post('/api/layouts/cartella-classic/preview')
      .send({ language: 'de', themeColors: { headerblue: '#000000' } });
    expect(wrongSlots.status).toBe(400);
  });
});
