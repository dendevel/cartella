# Creating a CV layout

This guide walks you through writing a new CV and cover-letter design (a **layout**) for
Cartella, from copying the example to sharing a `.zip` that others can install.
[LAYOUTS.md](LAYOUTS.md) is the reference for the interface itself; this page is the
how-to.

You need some LaTeX: a layout is a LaTeX class that turns a fixed set of commands into a
page. You do not need to touch Cartella's TypeScript code.

## Contents

1. [Quick start](#1-quick-start)
2. [How Cartella renders a layout](#2-how-cartella-renders-a-layout)
3. [The manifest](#3-the-manifest)
4. [The CV class](#4-the-cv-class)
5. [Two columns](#5-two-columns)
6. [The cover-letter class](#6-the-cover-letter-class)
7. [Packages, fonts and images](#7-packages-fonts-and-images)
8. [Testing](#8-testing)
9. [Sharing and installing](#9-sharing-and-installing)
10. [Adding a built-in layout to Cartella](#10-adding-a-built-in-layout-to-cartella)
11. [Licensing](#11-licensing)
12. [Troubleshooting](#12-troubleshooting)

## 1. Quick start

The repository contains a complete, commented example layout to start from:
[`docs/examples/layouts/example-starter/`](examples/layouts/example-starter/). It is one
column, shows the photo in the header, has a cover letter and implements every command
of the interface.

```
example-starter/
  layout.json                  manifest: name, colour slots, themes, which classes to use
  example-starter.sty          parts shared by CV and cover letter (colours, data, header)
  example-starter-cv.cls       the CV
  example-starter-letter.cls   the cover letter
```

1. **Copy** the folder into the `layouts` folder of your Cartella data folder and give it
   a new name. The folder name is the layout id: lowercase letters, digits and hyphens,
   for example `my-layout`.

   | Running Cartella as | Layouts folder |
   | --- | --- |
   | Desktop app, macOS | `~/Library/Application Support/Cartella/data/layouts/` |
   | Desktop app, Windows | `%APPDATA%\Cartella\data\layouts\` |
   | Desktop app, Linux | `~/.config/Cartella/data/layouts/` |
   | `npm run dev` from the repository | `backend/data/layouts/` |

   Create the `layouts` folder if it does not exist yet.

2. **Rename** everything that carries the old id:
   - the files: `my-layout.sty`, `my-layout-cv.cls`, `my-layout-letter.cls`;
   - in `layout.json`: `id`, `name`, `description`, `author`, `license` and the two
     `class` entries under `documents` (class names without `.cls`);
   - in the classes: `\ProvidesClass{…}` and `\RequirePackage{example-starter}`;
   - in the `.sty`: `\ProvidesPackage{…}`.

   Optionally replace the internal prefix `es@` with your own, so two layouts never
   share macro names in your head.

3. **Open "CV designs"** in Cartella. Your layout appears in the list (no restart needed).
   If it does not, it is listed under "These layouts could not be loaded" together with
   the reason.

4. **Pick it and use the PDF preview** while you edit the `.cls` and `.sty` files. Every
   preview compiles your current files. The preview re-renders when you change a colour,
   the language or the CV it shows, so after saving a file, flip DE/EN (or reopen the
   page) to see the change.

That is the whole loop. The rest of this guide explains what you are editing.

## 2. How Cartella renders a layout

Knowing the pipeline explains most of the rules below. For every CV or cover letter
Cartella:

1. creates an empty temporary **build folder**;
2. copies **all files of your layout folder** into it (hidden files and symbolic links are
   skipped, at most four folder levels deep);
3. copies the profile photo next to them as `photo.jpg` or `photo.png` (CV only, and only
   if your manifest says `"photo": true` and the user shows a photo);
4. writes a generated **`main.tex`** that loads your class and calls the interface
   commands with the user's data;
5. runs `latexmk -pdf` there, with **shell escape disabled** and TeX only allowed to read
   files in the build folder and the TeX installation;
6. returns `main.pdf` and deletes the build folder.

What this means for your layout:

- Your classes only ever see `main.tex`. Its structure is fixed and described in
  [LAYOUTS.md, section 4](LAYOUTS.md#4-what-a-layout-receives).
- All user text is **already escaped** for LaTeX, already in the target language
  (German or English), and dates are already formatted. Do not escape again and do not
  try to parse dates.
- Everything you `\input`, `\includegraphics` or `\RequirePackage` must be either **in
  your layout folder** (use relative paths) or **part of the TeX installation**.
  Absolute paths, `\write18` and anything outside the build folder fail.
- You decide everything about the look: fonts, colours, page breaks, headers and footers,
  column backgrounds, the width of the date column.

## 3. The manifest

`layout.json` tells Cartella what your layout is and which options it offers. The fields
and their rules are listed in [LAYOUTS.md, section 3](LAYOUTS.md#3-manifest-layoutjson);
here is what each one means for you.

| Field | What to put there |
| --- | --- |
| `apiVersion` | `1`. The version of the command interface your classes implement. |
| `id` | The folder name. Must not be the id of a built-in layout (`cartella-classic`). |
| `version` | Your own version string, e.g. `1.0.0`. Shown in the app. |
| `name`, `description` | German and English text shown on "CV designs". |
| `author`, `license` | Shown in the app. Use an SPDX id for the license if you can, e.g. `MIT` or `AGPL-3.0-or-later`. |
| `documents.cv.class` | Name of your CV class; the file `<name>.cls` must exist. |
| `documents.coverLetter.class` | Optional. Without it, cover letters use Cartella Classic's design (see [section 6](#6-the-cover-letter-class)). |
| `columns` | `["sidebar", "main"]` for two columns, `["main"]` for one. |
| `photo` | `true` if your CV shows the profile photo. With `false` you never get `\cvphoto`. |
| `colors` | 1 to 12 colour slots the user can edit in the theme editor. |
| `themes` | 1 to 50 colour presets. The first one is the default. |
| `texPackages` | Optional and informational: the TeX packages your classes need. |

### Colour slots and themes

Each entry in `colors` becomes a LaTeX colour named `cartella-<key>`. For a slot with the
key `accent`, `main.tex` contains

```latex
\definecolor{cartella-accent}{HTML}{2B6CB0}
```

right after `\documentclass`, with the value from the selected theme. Use it like any
xcolor colour: `\color{cartella-accent}`, `\textcolor{cartella-accent!40}{…}`.

Rules worth knowing:

- Slot keys are lowercase letters and digits, starting with a letter (`accent`,
  `sidebar2`).
- Every theme must set **exactly** the slot keys, as `#RRGGBB`.
- Your class must load `xcolor`, because the colour lines follow `\documentclass`
  directly. Also define every slot yourself with a default value, so a hand-written
  `main.tex` compiles too (the example does this in its `.sty`).
- Write a short `hint` for every slot that says where the colour is used. It is shown
  under the colour field in the theme editor.
- Users can save their own themes for your layout. If you add a slot in a later version,
  older custom themes get the value from your first theme for it, so they keep working.
- If a background colour can be light or dark, compute a readable text colour instead of
  adding a slot for it. Cartella Classic shows how (`\cc@textcolouron` in
  `backend/layouts/cartella-classic/cartella-classic.sty`).

## 4. The CV class

A CV class does three things: accept the language option, store the data Cartella sends
before `\begin{document}`, and define how every section command looks.

### The skeleton

```latex
\NeedsTeXFormat{LaTeX2e}
\ProvidesClass{my-layout-cv}[2026/11/23 My layout: CV]

% Cartella passes exactly one of these options.
\def\ml@language{ngerman}
\DeclareOption{ngerman}{\def\ml@language{ngerman}}
\DeclareOption{english}{\def\ml@language{english}}
\ProcessOptions\relax

\LoadClass[a4paper,10pt]{article}
\RequirePackage[T1]{fontenc}
\RequirePackage[utf8]{inputenc}
\RequirePackage[english,ngerman]{babel}
\RequirePackage{xcolor}                   % required: colour lines follow \documentclass
\AtBeginDocument{\expandafter\selectlanguage\expandafter{\ml@language}}

\definecolor{cartella-accent}{HTML}{2B6CB0}   % defaults for every colour slot

% Data sent before \begin{document}: store it, use it later.
\newcommand{\cvsetlabel}[2]{\expandafter\def\csname ml@label@#1\endcsname{#2}}
\newcommand{\cvlabel}[1]{\ifcsname ml@label@#1\endcsname\csname ml@label@#1\endcsname\fi}
\newcommand{\cvname}[2]{\def\ml@first{#1}\def\ml@last{#2}}
\newcommand{\cvdocumenttitle}[1]{\def\ml@title{#1}}
\def\ml@photo{}
\newcommand{\cvphoto}[1]{\def\ml@photo{#1}}

% The body: print the header here, then the sections follow.
\newenvironment{cvbody}{…header with \ml@first, \ml@last, \ml@title, \ml@photo…}{}
\newcommand{\cvswitchcolumn}{}           % see section 5 for two columns
…
```

`babel` with `ngerman` gives German hyphenation and a German `\today`; the user text is
already translated.

Labels: Cartella sends a few fixed words in the target language with
`\cvsetlabel{<key>}{<text>}`: `page`, `thesis`, `native`, `name` and `location`. Read
them back with `\cvlabel{page}` and so on. The example uses `page` in the footer,
`thesis` in the education entries and `native` for native languages.

### The commands, one by one

These are all commands and environments a CV class must define. The argument lists are
fixed by the interface; the table says what to watch out for. "May be empty" means the
argument is passed as `{}` when the user left the field blank.

| Command | Arguments | Notes |
| --- | --- | --- |
| `\cvsection{t}` | title | Starts every section. Keep the title with what follows (`\nobreak`). |
| `\cvgroup{t}` | group title | Before each group of skills or of a custom list. May be empty. |
| `cvpersonal` env. | – | Wraps the personal-data rows. |
| `\cvpersonalrow{l}{v}` | label, value | Name and location rows; the label is already translated. |
| `\cvcontact{k}{v}` | kind, value | Kind is `email`, `phone`, `linkedin`, `xing` or `github`. Choose an icon or word per kind. |
| `cvtimeline` env. | – | Wraps experience and education entries. |
| `\cvemployer{d}{e}` | dates, employer | One per employer, followed by its positions. |
| `\cvposition{d}{r}{s}{b}` | dates, role, subtitle, bullets | Subtitle may be empty. Bullets are `\item …` lines or empty; wrap them in a list only if not empty. |
| `\cvdegree{d}{i}{g}{n}{f}{t}` | dates, institution, degree, grade, field, thesis | Degree, grade, field and thesis may be empty. |
| `cvdatedlist` env. | – | Wraps certificates. |
| `\cvdated{d}{t}{n}` | date, title, note | Note may be empty. |
| `cvlevels` env. | style | Style is `dots` or `bars`. |
| `\cvlevel{l}{n}{m}` | label, level, max | Skills: max is 5. Level may be empty: then draw nothing. |
| `cvlanguages` env. | style | `dots` or `bars`, as above. |
| `\cvlanguage{n}{c}{l}{m}{x}{o}` | name, CEFR, level, max, native, note | Max is 4 (A1/A2 = 1 … C2 = 4). Native is `1` or `0`; for native speakers the level is empty, print `\cvlabel{native}` instead. CEFR and note may be empty. |
| `cvtags` env., `\cvtag{t}` | text | Tag style. |
| `cvinline` env., `\cvinlineitem{t}` | text | Items in running text; you choose the separator. |
| `cvbullets` env. | – | Bullet list; Cartella writes `\item …` inside. Usually `itemize`. |

A text block (profile, summary) has no command of its own: it is plain text right after
`\cvsection`, and blank lines separate paragraphs.

Each command is written on its own line in `main.tex`. Here is an excerpt of what your
class receives, generated from Cartella's sample CV:

```latex
\cvsection{Berufserfahrung}
\begin{cvtimeline}
\cvemployer{09/2016--heute}{Beispiel Software GmbH}
\cvposition{seit 07/2024}{Senior Software Engineer}{}{\item Technische Leitung … \item …}
\end{cvtimeline}

\cvsection{Sprachen}
\begin{cvlanguages}{dots}
\cvlanguage{Deutsch}{}{}{4}{1}{}
\cvlanguage{Englisch}{C1}{3}{4}{0}{}
\end{cvlanguages}
```

### Techniques that save time

All of these are used in the example layout.

- **Empty arguments.** A small test helps everywhere:

  ```latex
  \newcommand{\ml@ifempty}[1]{%
    \if\relax\detokenize{#1}\relax\expandafter\@firstoftwo\else\expandafter\@secondoftwo\fi}
  % usage: \ml@ifempty{#3}{<if empty>}{<if not empty>}
  ```

- **Line breaks in `main.tex` become spaces.** For commands that are set inline
  (`\cvtag`, `\cvinlineitem`), end the definition with `\ignorespaces`, or you get an
  extra space after every item.
- **Two-column rows.** A date column next to the content is easiest with two top-aligned
  `\parbox`es. Start each box with `\leavevmode` before any `\color` command, otherwise
  the boxes do not line up on their first baseline.
- **Dots and bars.** Loop over `1…max` with `\loop … \repeat` and colour each dot by
  comparing it with the level; for bars, `\rule{\dimexpr\barwidth*#1/#2\relax}{…}` gives
  the filled part.
- **Page breaks.** Put `\nobreak` after section titles, and keep an entry together by
  setting it in a box (a `\parbox` never breaks). Long sections then still break between
  entries.
- **Several pages.** Backgrounds that must appear on every page (a coloured sidebar, a
  header band) belong in the page background: `\AddToHook{shipout/background}{…}`.
  Cartella Classic draws its header band and sidebar this way.
- **Prefix your internal macros** (`\ml@…`) so they cannot clash with LaTeX or packages.
  The `@` works in `.cls` and `.sty` files without `\makeatletter`.

## 5. Two columns

With `"columns": ["sidebar", "main"]`, Cartella sorts the sections by the column the user
chose in the editor and sends

```latex
\begin{cvbody}
  … sidebar sections …
\cvswitchcolumn
  … main sections …
\end{cvbody}
```

The usual way to build this is the `paracol` package: open `paracol` in `cvbody`, call
`\switchcolumn` in `\cvswitchcolumn` and close it at the end of `cvbody`. `paracol` lets
both columns run over several pages. Set the column ratio with `\columnratio`, and draw
the sidebar background in the page background so it fills the whole page height.
[`cartella-classic-cv.cls`](../backend/layouts/cartella-classic/cartella-classic-cv.cls)
is a complete, working example of this, including the photo in the sidebar.

With `"columns": ["main"]`, everything comes after `\cvswitchcolumn` in the user's editor
order and the part before it is empty. You still have to define `\cvswitchcolumn` (it can
do nothing).

## 6. The cover-letter class

The cover letter is optional. If your manifest has no `coverLetter` entry, Cartella uses
Cartella Classic's letter. Colours of yours whose slot keys also exist in Cartella Classic
(`header`, `sidebar`, `accent`, `icons`) are passed over; the rest use Classic's defaults.
The app tells users about this on "CV designs".

A letter class starts like the CV class (language options, `xcolor`, `\cvsetlabel`,
`\cvname`, `\cvdocumenttitle`) and adds:

| Command | Notes |
| --- | --- |
| `\lettersender{…}` | Sender's address lines, already joined with `\\`. May be empty. |
| `\lettercontact{k}{v}` | Zero or more; kind is `email` or `phone`. Collect them, e.g. with `\g@addto@macro`. |
| `\letterrecipient{…}` | Recipient lines joined with `\\`. |
| `\letterplace{…}` | Sender's city, may be empty. The date is `\today`. |
| `\lettersubject{…}` | Subject line. |
| `cvletter` env. | Argument: the salutation. The paragraphs follow inside, separated by blank lines. |
| `\letterclosing{c}{n}` | Closing phrase and the full name. |
| `\letterenclosures{…}` | Optional; the whole line, e.g. "Anlagen: …". |
| `\letterps{…}` | Optional; the text without "P.S.". |

All address and subject data arrives before `\begin{document}`, so print the header,
addresses, place and date, and subject at the start of `cvletter`.

If sender and contacts go into a `tabular`, build the rows into a macro before the table
starts: an `\ifx … \fi` with `\\` inside a table cell is fragile.
[`example-starter-letter.cls`](examples/layouts/example-starter/example-starter-letter.cls)
shows this.

Common parts (fonts, colours, header, contact labels) are best kept in a shared `.sty`
that both classes load, as both example layouts do.

## 7. Packages, fonts and images

**Packages.** A layout can only use packages that exist in the TeX installation that
compiles it.

- The desktop apps ship a small TeX distribution (TinyTeX). It contains TinyTeX's base
  set (for example `geometry`, `xcolor`, `graphicx`, `hyperref`, `tools`, `lm`) plus the
  packages listed in
  [`desktop/scripts/tex-packages.txt`](../desktop/scripts/tex-packages.txt) (for example
  `paracol`, `enumitem`, `pgf`/TikZ, `fontawesome`, `raleway`). Layouts that others will
  install in the desktop app must stay within that set.
- When Cartella runs from the repository, it uses your own TeX installation, which
  usually has far more. Test with the desktop app before you share a layout.
- A small package that is missing can be shipped as a `.sty` file inside your layout
  folder, if its license allows that.

List what you use in `texPackages`. Cartella does not install anything from it, but it
tells others what the layout needs.

**Fonts.** Cartella compiles with pdfLaTeX, so use fonts that come as LaTeX packages
(`lmodern`, `raleway`, …). `fontspec` and system fonts do not work.

**Images.** Logos or decorations can go into the layout folder and be loaded with a
relative path, e.g. `\includegraphics{images/ornament.pdf}`. The profile photo arrives
through `\cvphoto{<file name>}`; scale it with `keepaspectratio` or clip it, since photos
come in any aspect ratio.

## 8. Testing

**In the app.** The preview on "CV designs" renders Cartella's sample CV (Max Mustermann)
or the CV of one of your profiles with your layout and the selected theme. Use its DE/EN
switch to check both languages. Also check:

- a real profile with your own longer texts, and a CV that runs over two pages;
- every theme, and a custom theme with extreme colours (very light and very dark);
- with and without a photo, if your layout shows one;
- all entry styles: dots, bars, tags, text and bullets, in skills, custom lists and
  languages (each group's style is set in the CV editor);
- the cover letter, with and without the optional fields (department, country,
  enclosures, P.S.).

The visual CV editor's HTML preview always approximates Cartella Classic. Use "Real PDF
preview" there to see your layout.

**In the repository.** `backend/src/__tests__/exampleLayouts.test.ts` checks every
layout under `docs/examples/layouts/`: the manifest is valid, every interface command
is defined, and a CV with every section type and a cover letter compile in German and
English. To run your own layout through the same checks, put it in that folder
temporarily and run

```sh
npm test -w backend -- exampleLayouts
```

This needs `latexmk` on your `PATH`.

**By hand.** If a compile error is hard to find, write a small `main.tex` in the form
shown in [LAYOUTS.md, section 4](LAYOUTS.md#4-what-a-layout-receives), put it next to
your classes and run `latexmk -pdf main.tex`. You then see the full LaTeX log.

## 9. Sharing and installing

1. Zip the layout: either the files themselves or the layout folder at the top level of
   the archive. Leave out build files (`.aux`, `.log`, `.pdf`).
2. Others install it on "CV designs" with "Install layout…".

On installing, Cartella checks the file names, validates the manifest, checks that the
classes exist and renders the sample CV with the layout. Only if all of that succeeds is
the layout installed. A layout with the same id replaces the installed one, which is how
you ship an update (raise `version`). Limits: 10 MB per `.zip`, 200 files, 30 MB
unpacked, four folder levels; hidden files and file names with `..` or `\` are rejected.

An installed layout can be removed on "CV designs" as long as no application uses it.

Tell people what they are installing: a layout is LaTeX code that runs on their computer.
Cartella's sandbox ([LAYOUTS.md, section 5](LAYOUTS.md#5-safety)) keeps it from running
programs or reading files, but the author still decides how their documents look.

## 10. Adding a built-in layout to Cartella

Built-in layouts ship with the app and cannot be removed by the user. To add one:

1. Put the folder into [`backend/layouts/`](../backend/layouts/). The desktop build copies
   that folder into the app.
2. Add every TeX package it needs that is not in TinyTeX's base set to
   [`desktop/scripts/tex-packages.txt`](../desktop/scripts/tex-packages.txt), and the
   matching package to `.devcontainer/Dockerfile` if the dev container lacks it.
3. The layout must be under a license compatible with Cartella's AGPL-3.0-or-later (see
   the next section) and get an entry in
   [`THIRD-PARTY-NOTICES.md`](../THIRD-PARTY-NOTICES.md) if it is not Cartella's own
   work.
4. Add render tests like those for Cartella Classic (`renderCv.test.ts`,
   `renderCoverLetter.test.ts`), and add it to the expectations in `layouts.test.ts`.
5. Build the desktop app (see [DESKTOP-APPS.md](DESKTOP-APPS.md)) and check that the
   layout renders there, since the bundled TinyTeX has fewer packages than a full TeX
   installation.

## 11. Licensing

A layout is code, and its author decides its license; state it in `license` in the
manifest and at the top of each file.

- **Your own layout**, written from scratch, can use any license. Built-in layouts must be
  compatible with Cartella's AGPL-3.0-or-later; MIT, BSD, LPPL or the AGPL itself are
  fine.
- **Based on someone else's template**: you may only adapt it if its license allows
  that, and you must keep its license and credit the original. A "NonCommercial" license
  (such as CC BY-NC) is **not** compatible with the AGPL, so such a template cannot become
  part of Cartella, and you should not share an adaptation under a different license.
- **Inspired by a look** (two columns, a coloured header, a timeline) is not copying.
  General design ideas are not protected; code and distinctive artwork are. If you
  rebuild a look, write your own code without copying from the original, and do not
  reuse its name, logos or images. That is how Cartella Classic was made.
- Fonts and icons have their own licenses (usually SIL OFL); bundling them in a layout
  is allowed under those, but keep their license notice.

## 12. Troubleshooting

| Message or symptom | Cause |
| --- | --- |
| "Folder name is not a valid layout id" | The folder name has capitals, spaces or other characters. Use `a-z`, `0-9` and `-`. |
| "Layout id … does not match its folder name …" | `id` in `layout.json` differs from the folder name. |
| "layout.json: …: …" | A manifest field is missing or invalid; the message names the field, e.g. `themes.0.colors`. |
| "Theme colors must match the color slots" | A theme lacks a slot key, or has one that is not in `colors`. |
| "Class file … is missing" | The `class` in `documents` does not match a `.cls` file name (without `.cls`, case-sensitive). |
| "A built-in layout … already exists" | Your id is taken by a built-in layout. Pick another one. |
| "Unsupported layout API version" | `apiVersion` is not `1`. |
| Install fails with "could not render the sample CV (…)" | A LaTeX error; the text in brackets is the first error line. Compile the CV in the preview or by hand to see more. |
| "Undefined control sequence" | A command of the interface is missing in your class, or a package is missing. Compare with the table in [section 4](#4-the-cv-class). |
| "File `….sty' not found" | The package is not in the TeX installation. See [section 7](#7-packages-fonts-and-images). |
| "accessed a file outside the build folder" | The layout used an absolute path or tried to read a file outside the layout folder. Use relative paths to files in the layout. |
| Preview works in development, not in the desktop app | The desktop app's TeX has fewer packages. See [section 7](#7-packages-fonts-and-images). |
| Extra spaces between tags or inline items | End the command with `\ignorespaces` (see [section 4](#techniques-that-save-time)). |
| Date column and content do not line up | Start each `\parbox` with `\leavevmode` before `\color`. |
