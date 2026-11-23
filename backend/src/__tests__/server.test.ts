import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { request as httpRequest } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { startServer } from '../server.js';
import type { RunningServer } from '../server.js';

let frontendDir: string;
let running: RunningServer;

beforeAll(async () => {
  frontendDir = await mkdtemp(join(tmpdir(), 'cartella-frontend-'));
  await writeFile(join(frontendDir, 'index.html'), '<html>SPA</html>');
  await writeFile(join(frontendDir, 'app.js'), 'console.log(1)');
  running = await startServer({ host: '127.0.0.1', port: 0, frontendDir, restrictHostHeader: true });
});

afterAll(async () => {
  await running.close();
  await rm(frontendDir, { recursive: true, force: true });
});

/** Raw request so the Host header can be set freely (fetch forbids it). */
function get(path: string, host = `127.0.0.1:${running.port}`): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest({ host: '127.0.0.1', port: running.port, path, headers: { host } }, (res) => {
      let body = '';
      res.on('data', (chunk) => (body += chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

describe('startServer (desktop mode)', () => {
  it('binds to loopback on a free port and serves the API', async () => {
    expect(running.url).toBe(`http://127.0.0.1:${running.port}`);
    const res = await get('/api/health');
    expect(res.status).toBe(200);
    expect(JSON.parse(res.body)).toEqual({ status: 'ok' });
  });

  it('serves the frontend build and falls back to index.html for client routes', async () => {
    expect((await get('/app.js')).body).toBe('console.log(1)');
    expect((await get('/profiles/x/applications')).body).toBe('<html>SPA</html>');
  });

  it('keeps unknown API routes a 404 instead of returning the SPA shell', async () => {
    const res = await get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).not.toContain('SPA');
  });

  it('rejects foreign Host headers (DNS rebinding)', async () => {
    expect((await get('/api/health', `evil.example:${running.port}`)).status).toBe(403);
    expect((await get('/api/health', `localhost:${running.port}`)).status).toBe(200);
  });

  it('sends no permissive CORS header', async () => {
    const res = await new Promise<{ headers: Record<string, unknown> }>((resolve, reject) => {
      const req = httpRequest(
        { host: '127.0.0.1', port: running.port, path: '/api/health', headers: { origin: 'https://evil.example' } },
        (r) => {
          r.resume();
          r.on('end', () => resolve({ headers: r.headers }));
        },
      );
      req.on('error', reject);
      req.end();
    });
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
