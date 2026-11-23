// Bundles the Electron main process and the complete backend into two ESM
// files under dist/. Everything except Electron itself is inlined, so the
// packaged app needs no node_modules.
import { build } from 'esbuild';

const shared = {
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  sourcemap: 'linked',
  logLevel: 'info',
  // CommonJS dependencies (express, multer, ...) call require() for Node
  // built-ins, which an ESM bundle doesn't provide on its own.
  banner: {
    js: "import { createRequire as __bmCreateRequire } from 'node:module'; const require = __bmCreateRequire(import.meta.url);",
  },
};

await build({ ...shared, entryPoints: ['src/server.ts'], outfile: 'dist/server.mjs' });
await build({ ...shared, entryPoints: ['src/main.ts'], outfile: 'dist/main.mjs', external: ['electron'] });
