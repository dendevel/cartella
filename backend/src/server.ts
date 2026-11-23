import { createServer } from 'node:http';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import express from 'express';
import { app as apiApp } from './app.js';
import { migrateLegacyLayoutData } from './layouts/legacyMigration.js';

export interface StartServerOptions {
  /** Interface to bind. The desktop app always passes '127.0.0.1' so the
   * API (and the user's application data behind it) is never reachable
   * from the network. */
  host?: string;
  /** 0 = pick any free port (desktop app). */
  port?: number;
  /** Built frontend (`frontend/dist`) to serve next to the API, with SPA
   * fallback. Omitted in development, where Vite serves the frontend and
   * proxies `/api` here. */
  frontendDir?: string;
  /** Only accept requests whose Host header names this server (loopback
   * address or localhost plus the actual port). Guards against DNS
   * rebinding: a web page in the user's browser could otherwise point its
   * own domain at 127.0.0.1 and read the API as same-origin. */
  restrictHostHeader?: boolean;
}

export interface RunningServer {
  server: Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export async function startServer(options: StartServerOptions = {}): Promise<RunningServer> {
  await migrateLegacyLayoutData();
  const root = express();
  let actualPort = 0;

  if (options.restrictHostHeader) {
    root.use((req, res, next) => {
      const allowed = [`127.0.0.1:${actualPort}`, `localhost:${actualPort}`];
      if (!allowed.includes(req.headers.host ?? '')) {
        res.status(403).send('Forbidden');
        return;
      }
      next();
    });
  }

  root.use(apiApp);

  if (options.frontendDir) {
    const frontendDir = options.frontendDir;
    root.use(express.static(frontendDir, { index: 'index.html' }));
    // Client-side routes (react-router) all resolve to the SPA shell; only
    // /api stays a real 404 for unknown endpoints.
    root.get(/^(?!\/api\/).*/, (_req, res) => {
      res.sendFile(join(frontendDir, 'index.html'));
    });
  }

  return new Promise((resolve, reject) => {
    const server = createServer(root);
    server.on('error', reject);
    server.listen({ port: options.port ?? 0, host: options.host }, () => {
      actualPort = (server.address() as AddressInfo).port;
      const host = options.host && options.host !== '0.0.0.0' && options.host !== '::' ? options.host : 'localhost';
      resolve({
        server,
        port: actualPort,
        url: `http://${host}:${actualPort}`,
        close: () => new Promise<void>((done, fail) => server.close((err) => (err ? fail(err) : done()))),
      });
    });
  });
}
