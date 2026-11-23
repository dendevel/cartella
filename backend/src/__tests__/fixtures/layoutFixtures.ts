import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { layoutManifestSchema, type LayoutManifest } from '../../layouts/manifest.js';

const here = dirname(fileURLToPath(import.meta.url));

/** Folder of the built-in layouts in the repo. */
export const BUILT_IN_LAYOUTS_DIR = join(here, '..', '..', '..', 'layouts');

/** The manifest of the built-in "cartella-classic" layout. */
export function classicManifest(): LayoutManifest {
  const raw = readFileSync(join(BUILT_IN_LAYOUTS_DIR, 'cartella-classic', 'layout.json'), 'utf-8');
  return layoutManifestSchema.parse(JSON.parse(raw));
}

/** A minimal valid manifest for a one-column layout. */
export function oneColumnManifest(overrides: Partial<LayoutManifest> = {}): LayoutManifest {
  return layoutManifestSchema.parse({
    apiVersion: 1,
    id: 'test-plain',
    version: '1.0.0',
    name: { de: 'Schlicht', en: 'Plain' },
    documents: { cv: { class: 'test-plain-cv' } },
    columns: ['main'],
    photo: false,
    colors: [{ key: 'accent', label: { de: 'Akzent', en: 'Accent' } }],
    themes: [{ id: 'default', name: { de: 'Standard', en: 'Default' }, colors: { accent: '#336699' } }],
    ...overrides,
  });
}
