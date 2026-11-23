// Entry point of the server bundle (dist/server.mjs): the complete backend,
// loaded by main.ts and by the CI smoke test (scripts/smoke-test.mjs).
export { startServer } from '../../backend/src/server.js';
export type { RunningServer, StartServerOptions } from '../../backend/src/server.js';
