# Third-party notices

Cartella's own code is licensed under the
[GNU Affero General Public License v3.0 or later](LICENSE) (AGPL-3.0-or-later).
It builds on the following third-party work.

## CV and cover-letter layout

The built-in layout "Cartella Classic" (`backend/layouts/cartella-classic/`) is Cartella's
own work under the AGPL. Earlier versions used an adapted copy of the Simple Hipster CV
template by LaTeX Ninja (CC BY-NC-SA 4.0); that template has been removed and the layout
rewritten from scratch.

Layouts a user installs into the data folder are not part of Cartella; each carries its
own license in its `layout.json`.

## Bundled in the desktop apps

| Component | License | Source |
| --- | --- | --- |
| Electron (incl. Chromium and Node.js) | MIT (Chromium/Node components: see `LICENSES.chromium.html` shipped with the app) | <https://www.electronjs.org> |
| TinyTeX / TeX Live (pdfLaTeX, latexmk and the packages in `desktop/scripts/tex-packages.txt`) | Free software licenses of the individual packages (e.g. LPPL, GPL, OFL); TinyTeX scripts GPL-2.0 | <https://github.com/rstudio/tinytex-releases>, <https://tug.org/texlive/> |
| Raleway font (LaTeX package `raleway`) | SIL Open Font License 1.1 | <https://ctan.org/pkg/raleway> |
| Font Awesome 4 (LaTeX package `fontawesome`) | Font: SIL OFL 1.1, LaTeX code: LPPL 1.3 | <https://ctan.org/pkg/fontawesome> |

## npm dependencies (frontend and backend)

| Package | License |
| --- | --- |
| React, React DOM, React Router, TanStack Query | MIT |
| Font Awesome Free SVG icons (`@fortawesome/free-*-svg-icons`) | Icons CC BY 4.0, code MIT |
| Manrope (`@fontsource-variable/manrope`) | SIL Open Font License 1.1 |
| Express, Multer, @cantoo/pdf-lib (pdf-lib fork; with culori, node-html-better-parser), Zod, fflate | MIT |
| tslib | 0BSD |

Development-only tools (Vite, Vitest, TypeScript, esbuild, electron-builder, Testing
Library, Playwright) are not part of the distributed apps. Each package's full license
text is in its folder under `node_modules/` after `npm ci`.
