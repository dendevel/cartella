# Cartella

A desktop app for writing job applications: keep your CV once, tailor it per application,
add a cover letter and attachments, and export everything as polished PDFs typeset with LaTeX.
Runs entirely on your own computer, with no account and no cloud.

The interface is available in English and German; CVs and cover letters can be
generated in **German or English**.

![CV editor with live preview](docs/screenshots/cv-editor.png)

## Features

- **Profiles** with personal data, contact details and a profile photo. Several profiles
  are possible, for example for different people or career directions.
- **Visual CV editor** with a live preview: click a section to edit it, drag sections to
  reorder them or move them between sidebar and main column, hide or remove them.
  A form-based editor is available too.
- **Bilingual content:** every entry has a German and an English text, so one CV yields
  both language versions.
- **Section types** for work experience (several positions at one employer), education,
  skills (dots, bars, tags, bullet points or text), languages with CEFR levels, certificates, free text and
  custom lists.
- **Applications** per employer and position, each with its own language and design.
  Four steps (details, cover letter, CV, documents & export) are shown as tiles with
  progress, and the app suggests the next open step.
- **Cover letter** with a visual editor: click sender, recipient, subject, text or
  enclosures on the letter preview and edit them beside it. A real PDF preview shows the
  typeset result; a form-based editor is available too.
- **CV per application:** the CV can be adjusted for a single application and the
  changes copied back to the profile.
- **Attachments** (certificates, references as PDF) stored in the profile and combined
  with CV and cover letter via **drag-and-drop bundles** into one or several PDFs with
  custom file names. Unsaved bundle changes are saved before download, and documents
  that could not be included (missing or password-protected) are listed in a warning.
- **CV designs:** a built-in layout with several colour themes, your own themes with a
  colour editor, and a real PDF preview. Further **layouts** can be installed as a .zip
  directly in the app; anyone can write one against the documented
  [layout interface](docs/LAYOUTS.md), following the
  [guide to creating layouts](docs/CREATING-LAYOUTS.md).
- **App appearance:** light/dark mode, accent colour, corner style and text size.
- **Private by design:** all data stays in a local folder on your computer.

![Application with its four steps](docs/screenshots/application-steps.png)

| Cover letter | Documents and export |
| --- | --- |
| ![Visual cover letter editor](docs/screenshots/cover-letter.png) | ![Document bundles](docs/screenshots/documents.png) |

Generated CVs in three of the built-in designs (sample data):

![Three CV designs](docs/screenshots/cv-designs.png)

Dark mode:

![CV editor in dark mode](docs/screenshots/cv-editor-dark.png)

## Download and install

Ready-to-use apps are attached to every [release](https://github.com/dendevel/cartella/releases/latest).
They include everything needed, including a small LaTeX distribution; you do not need
to install Node.js or LaTeX.

| System | File | Guide |
| --- | --- | --- |
| macOS 12+ (Apple silicon) | `Cartella-<version>-arm64.dmg` | [Install on macOS](docs/INSTALLATION-MAC.md) |
| Windows 10/11 (x64) | `Cartella-<version>-Setup-x64.exe` | [Install on Windows](docs/INSTALLATION-WINDOWS.md) |
| Debian 12+ / Ubuntu 22.04+ (x64) | `Cartella-<version>-amd64.deb` | [Install on Linux](docs/INSTALLATION-LINUX.md) |

The apps are not signed with a paid certificate. macOS and Windows therefore ask once
for confirmation on first launch; the guides above show how.

## Where your data is stored

Profiles, CVs, applications, photos and attachments are stored only on your computer:

| System | Folder |
| --- | --- |
| macOS | `~/Library/Application Support/Cartella/data` |
| Windows | `%APPDATA%\Cartella\data` |
| Linux | `~/.config/Cartella/data` |

Back up this folder to back up your data. Updating or reinstalling the app keeps it.

## Development

The repository is an npm workspace:

| Folder | Contents |
| --- | --- |
| `frontend/` | React + TypeScript UI (Vite) |
| `backend/` | Express + TypeScript API, layout interface and LaTeX generation (`src/layouts/`), PDF merging with @cantoo/pdf-lib |
| `backend/layouts/` | Built-in CV/cover-letter layouts (see [docs/LAYOUTS.md](docs/LAYOUTS.md)) |
| `packages/shared/` | Types and helpers shared by frontend and backend |
| `desktop/` | Electron shell, packaging with electron-builder, TinyTeX staging |
| `docs/` | Installation guides, [desktop build notes](docs/DESKTOP-APPS.md), [layout reference](docs/LAYOUTS.md), [guide to creating layouts](docs/CREATING-LAYOUTS.md) with an example layout in `docs/examples/layouts/` |

### Requirements

- Node.js 24 (20 or later should work) and npm
- A LaTeX distribution with `latexmk` and `pdflatex`, plus the packages listed in
  [`desktop/scripts/tex-packages.txt`](desktop/scripts/tex-packages.txt)
  (for example TeX Live with `texlive-latex-extra` and `texlive-fonts-extra` on Debian/Ubuntu,
  or MacTeX). The [dev container](.devcontainer/) has everything preinstalled.

### Run locally

```bash
npm ci
npm run seed -w backend   # optional: creates a sample profile "Max Mustermann"
npm run dev               # backend on http://127.0.0.1:4000, frontend on http://localhost:5173
```

In development the data lives in `backend/data/` (ignored by git). Set
`CARTELLA_DATA_DIR` to use another folder.

### Tests and type checks

```bash
npm test                  # backend tests (Vitest; rendering tests need latexmk)
npm test -w frontend      # frontend tests (Vitest + Testing Library)
npm run typecheck
```

### Building the desktop apps

Releases are built by GitHub Actions ([`release-apps.yml`](.github/workflows/release-apps.yml))
whenever a GitHub release is published. How to prepare a release (changelog and version)
and how to build locally is described in [docs/DESKTOP-APPS.md](docs/DESKTOP-APPS.md).

## Contributing and security

Bugs, ideas and planned work are tracked in [GitHub issues](https://github.com/dendevel/cartella/issues).
See [CONTRIBUTING.md](CONTRIBUTING.md) for how to contribute, and [SECURITY.md](SECURITY.md)
for how to report a vulnerability privately.

## About the name

*Cartella* is Italian for a folder, a portfolio or a document case: the thing you carry
your papers in, and the thing a job application traditionally went out in. The app is
meant to be exactly that, one case that holds your CV, cover letters and certificates and
hands them over neatly put together. The idea goes back a long way: the Romans kept their
letters and documents in a *scrinium*, a round case for scrolls, and *cartella* is a
descendant of the Latin *charta*, paper.

## License

Copyright © 2026 dendevel

Cartella is free software: you can redistribute it and/or modify it under the terms of
the [GNU Affero General Public License, version 3](LICENSE) or (at your option) any later
version (AGPL-3.0-or-later). It comes without any warranty. In short: you may use, study,
change and share it, but if you distribute it, or let others use a modified version over a
network, you have to publish the complete source code of your version under the same
license.

The built-in CV layout in [`backend/layouts/cartella-classic/`](backend/layouts/cartella-classic/)
is part of Cartella and under the same license. Layouts you install yourself keep their own
licenses (each states it in its `layout.json`).
See [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for all third-party licenses.

All names and data in the screenshots and sample files are fictional.
