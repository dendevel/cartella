import { startServer } from './server.js';

// Development entry point (`npm run dev`); the desktop app calls
// `startServer` itself. No host given, so this keeps listening on all
// interfaces like before -- Vite's proxy reaches it via `localhost`,
// which Node may resolve to ::1.
const { url } = await startServer({ port: Number(process.env.PORT ?? 4000) });
console.log(`cartella backend listening on ${url}`);
