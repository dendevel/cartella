// Fails the desktop build early when desktop/.tinytex holds no TinyTeX for
// the target platform. electron-builder would otherwise happily package the
// app without (or with the wrong) LaTeX, and the app would only fail at
// startup. Usage: node scripts/check-tinytex.mjs mac|win|linux
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// TeX Live's binary folder per target (see prepare-tinytex.sh).
const targets = {
  mac: { dir: /-darwin$/, pdflatex: 'pdflatex' },
  win: { dir: /^win/, pdflatex: 'pdflatex.exe' },
  linux: { dir: /^x86_64-linux$/, pdflatex: 'pdflatex' },
};

const target = targets[process.argv[2]];
if (!target) {
  console.error(`Usage: node scripts/check-tinytex.mjs ${Object.keys(targets).join('|')}`);
  process.exit(2);
}

const binRoot = join(import.meta.dirname, '..', '.tinytex', 'bin');
const found = existsSync(binRoot) ? readdirSync(binRoot) : [];
const ok = found.some((name) => target.dir.test(name) && existsSync(join(binRoot, name, target.pdflatex)));

if (!ok) {
  console.error(
    [
      `No TinyTeX for this target in ${binRoot}`,
      `(found: ${found.length ? found.join(', ') : 'nothing'}).`,
      'Run desktop/scripts/prepare-tinytex.sh on this machine first; it replaces',
      'a TinyTeX that was staged for another platform.',
    ].join('\n'),
  );
  process.exit(1);
}
