import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Filesystem locations the backend depends on. The defaults point into the
// repo (backend/data, backend/src/templates) for development; the desktop
// app (desktop/src/main.ts) overrides them via env vars, since inside a
// bundled app a path relative to a source module no longer means anything,
// and user data belongs in ~/Library/Application Support instead.
// Read lazily on every call, like the stores' own test overrides
// (PROFILES_DATA_DIR/THEMES_DATA_DIR), which still take precedence.

function srcDir(): string {
  return dirname(fileURLToPath(import.meta.url));
}

/** Root of all persistent data (profiles, applications, attachments,
 * photos, custom themes). */
export function dataRoot(): string {
  return process.env.CARTELLA_DATA_DIR ?? join(srcDir(), '..', 'data');
}

/** Directory holding the layouts that ship with Cartella (one folder per
 * layout, see docs/LAYOUTS.md). */
export function builtInLayoutsDir(): string {
  return process.env.CARTELLA_LAYOUTS_DIR ?? join(srcDir(), '..', 'layouts');
}

/** Directory holding layouts the user installed. */
export function userLayoutsDir(): string {
  return process.env.USER_LAYOUTS_DIR ?? join(dataRoot(), 'layouts');
}
