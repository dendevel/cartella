import { startServer } from './server.js';

// Development entry point (`npm run dev`); the desktop app calls
// `startServer` itself. Binds to the loopback interface only, so the API
// (and the application data behind it) is not reachable from the local
// network while the dev server runs. Set HOST (e.g. HOST=0.0.0.0) to expose
// it on purpose. Vite's proxy targets 127.0.0.1 directly, so it does not
// depend on whether `localhost` resolves to IPv4 or IPv6.
const { url } = await startServer({
  host: process.env.HOST ?? '127.0.0.1',
  port: Number(process.env.PORT ?? 4000),
});
console.log(`cartella backend listening on ${url}`);
