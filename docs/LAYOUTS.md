# Layouts

Cartella renders CVs and cover letters with LaTeX. A **layout** decides how a document
looks; Cartella decides what goes into it. The two meet at a small, versioned interface,
so layouts can ship with the app or be installed by the user without touching Cartella's
code.

This page is the reference. For a step-by-step guide to writing a new layout, see
[CREATING-LAYOUTS.md](CREATING-LAYOUTS.md).

- Built-in layout: [`backend/layouts/cartella-classic/`](../backend/layouts/cartella-classic/)
- Commented example to copy (one column, photo, cover letter):
  [`docs/examples/layouts/example-starter/`](examples/layouts/example-starter/)
- Smallest possible layout (CV only, used by the tests):
  [`backend/src/__tests__/fixtures/layouts/test-plain/`](../backend/src/__tests__/fixtures/layouts/test-plain/)
- Code: [`backend/src/layouts/`](../backend/src/layouts/) (manifest schema, discovery,
  `main.tex` generator, compiling, installing)

## 1. What a layout is

A folder whose name is the layout id:

```
my-layout/
  layout.json            manifest (required)
  my-layout-cv.cls       LaTeX class for the CV (required)
  my-layout-letter.cls   LaTeX class for the cover letter (optional)
  ...                    any .sty, .tex, font or image files the classes load
```

A layout contains no JavaScript; installing one never runs app code. Hidden files and
symbolic links are ignored, and at most four folder levels are copied.

## 2. Where layouts come from

| Source | Location | |
| --- | --- | --- |
| Built-in | `backend/layouts/<id>/` (desktop app: `resources/layouts/<id>/`) | read-only |
| User | `<data dir>/layouts/<id>/` | install, replace, remove |

- Both folders are scanned on every request, so a layout copied into the data folder
  appears without a restart.
- A folder is only offered if its manifest is valid, its id equals the folder name and
  every class it names exists. Other folders are listed by `GET /api/layouts/problems`
  and shown on "CV designs".
- A user layout may not use the id of a built-in one.
- "CV designs" → "Install layout…" takes a `.zip` with the layout files at the top level
  or inside one folder (`POST /api/layouts`, max. 10 MB, 200 files). Cartella checks the
  file names, validates the manifest and renders the sample CV with the layout before
  installing it; a layout with the same id is replaced.
- A user layout can be removed (`DELETE /api/layouts/:id`) unless an application still
  uses it.

## 3. Manifest (`layout.json`)

```jsonc
{
  "apiVersion": 1,                          // interface version, see section 6
  "id": "my-layout",                        // lowercase letters, digits, hyphens; = folder name
  "version": "1.0.0",
  "name":        { "de": "Mein Layout", "en": "My Layout" },
  "description": { "de": "…", "en": "…" },  // optional
  "author": "…",                            // optional
  "license": "AGPL-3.0-or-later",           // optional, shown in the app
  "documents": {
    "cv":          { "class": "my-layout-cv" },
    "coverLetter": { "class": "my-layout-letter" }   // optional
  },
  "columns": ["sidebar", "main"],           // or ["main"] for one column
  "photo": true,                            // can show the profile photo
  "colors": [                               // colour slots the user can edit (1-12)
    { "key": "header", "label": { "de": "Kopfzeile", "en": "Header" },
      "hint": { "de": "…", "en": "…" } }    // hint optional
  ],
  "themes": [                               // presets, the first one is the default
    { "id": "default", "name": { "de": "Standard", "en": "Default" },
      "colors": { "header": "#404040" } }   // exactly the slot keys, #RRGGBB
  ],
  "texPackages": ["paracol"]                // optional, informational
}
```

Theme colours belong to a layout: the theme editor shows exactly the slots the manifest
declares, and custom themes are stored per layout (`<data dir>/themes/<layout id>/`).

Without a `coverLetter` class, cover letters use the default layout's design, with that
layout's default colours overridden by slots of the same name.

With `"columns": ["main"]`, all sections go into the main column in editor order.
With `"photo": false`, the photo is never passed.

## 4. What a layout receives

Cartella writes `main.tex` next to the layout's files in a fresh build folder and runs
`latexmk -pdf` there. All user text is already escaped for LaTeX and already in the
target language; dates are already formatted. A CV looks like this:

```latex
\documentclass[ngerman]{my-layout-cv}       % or [english]
\definecolor{cartella-header}{HTML}{404040} % one line per colour slot
\cvsetlabel{page}{Seite}                    % fixed strings in the target language:
\cvsetlabel{thesis}{Abschlussarbeit}        %   page, thesis, native, name, location
\cvsetlabel{native}{Muttersprache}
\cvsetlabel{name}{Name}
\cvsetlabel{location}{Ort}
\cvname{Max}{Mustermann}
\cvdocumenttitle{Lebenslauf}
\cvphoto{photo.jpg}                         % only if a photo is shown
\begin{document}
\begin{cvbody}
  … sections in the sidebar column …
\cvswitchcolumn
  … sections in the main column …
\end{cvbody}
\end{document}
```

The class must accept the options `ngerman` and `english`, load `xcolor` (the colour
lines follow `\documentclass`), and define every command below. `\cvlabel{<key>}` is the
usual way to read a label back, but how a layout stores them is up to it. One-column
layouts get an empty sidebar part, and `\cvswitchcolumn` is still emitted.

### CV sections

Every section starts with `\cvsection{<title>}`, followed by:

| Section | Commands |
| --- | --- |
| Personal data | `\begin{cvpersonal}` · `\cvpersonalrow{<label>}{<value>}` (name, location) · `\cvcontact{<kind>}{<value>}` with kind `email`, `phone`, `linkedin`, `xing` or `github` · `\end{cvpersonal}` |
| Experience | `\begin{cvtimeline}` · `\cvemployer{<dates>}{<employer>}` · `\cvposition{<dates>}{<role>}{<subtitle>}{<\item … \item …>}` · `\end{cvtimeline}` |
| Education | `\begin{cvtimeline}` · `\cvdegree{<dates>}{<institution>}{<degree>}{<grade>}{<field>}{<thesis title>}` · `\end{cvtimeline}` |
| Certificates | `\begin{cvdatedlist}` · `\cvdated{<date>}{<title>}{<note>}` · `\end{cvdatedlist}` |
| Skills, custom lists | per group `\cvgroup{<title>}`, then an entry block (below) |
| Languages, dots/bars | `\begin{cvlanguages}{dots\|bars}` · `\cvlanguage{<name>}{<CEFR>}{<level>}{<max>}{<native 0/1>}{<note>}` · `\end{cvlanguages}` |
| Languages, other styles | an entry block; CEFR and "native" are folded into the note |
| Text block | the text; blank lines separate paragraphs |

Entry blocks, chosen per group:

| Style | Commands |
| --- | --- |
| dots, bars | `\begin{cvlevels}{dots\|bars}` · `\cvlevel{<label>}{<level>}{<max>}` · `\end{cvlevels}` |
| tags | `\begin{cvtags}` · `\cvtag{<text>}` · `\end{cvtags}` |
| text | `\begin{cvinline}` · `\cvinlineitem{<text>}` · `\end{cvinline}` |
| bullets | `\begin{cvbullets}` · `\item <text>` · `\end{cvbullets}` |

Optional arguments that are not set are passed empty (`{}`), including `<level>` of an
entry without a level. Skill levels use `<max>` 5, language levels 4 (CEFR A1/A2 = 1,
B1/B2 = 2, C1 = 3, C2 = 4).

Page breaks, column backgrounds on later pages, running headers, the width of date
columns and so on are entirely the layout's business. "Cartella Classic" shows one way to
do all of these.

### Cover letter

```latex
\documentclass[ngerman]{my-layout-letter}
\definecolor{cartella-…}{HTML}{…}
\cvsetlabel{…}{…}
\cvname{Max}{Mustermann}
\cvdocumenttitle{Anschreiben}
\lettersender{Musterstraße 1 \\ 12345 Musterstadt}   % address lines, may be empty
\lettercontact{email|phone}{<value>}                  % zero or more
\letterrecipient{Firma \\ Abteilung \\ Straße \\ PLZ Ort \\ Land}
\letterplace{<sender city, may be empty>}             % the date is \today
\lettersubject{<subject>}
\begin{document}
\begin{cvletter}{<salutation>}
<paragraphs, separated by blank lines>
\letterclosing{<closing>}{<full name>}
\letterenclosures{<text>}                             % optional
\letterps{<text>}                                     % optional, without "P.S."
\end{cvletter}
\end{document}
```

## 5. Safety

User layouts are LaTeX written by someone else. Cartella compiles every document with
shell escape disabled and kpathsea's `openin_any=p` and `openout_any=p`, so a layout can
neither run programs nor read or write files outside the build folder and the TeX
installation. As a second line of defence, Cartella checks the list of files TeX
opened (`main.fls`) and rejects the document if any of them lies outside the build
folder and the TeX installation. The build folder contains only the layout's files, `main.tex` and, for a
CV, the profile photo; it is deleted after every render. Installing still means trusting
the layout's author with how your documents look.

## 6. Versioning

`apiVersion` is the version of this interface; Cartella currently supports `1`. A
layout with an unsupported version is listed as a problem instead of being offered.
Changes that would break existing layouts (renaming or removing a command, changing its
arguments) need a new version.

## 7. Writing a layout

See [CREATING-LAYOUTS.md](CREATING-LAYOUTS.md) for the full guide. In short:

1. Copy [`example-starter`](examples/layouts/example-starter/) (or `cartella-classic`
   for two columns) into `<data dir>/layouts/` under a new folder name, and set the same
   `id` in `layout.json`.
2. Rename the class files and the `documents` entries to match.
3. Open "CV designs", pick the layout and use the live preview while you edit the
   classes; every preview compiles the current files.
4. To share it, zip the folder; others install it with "Install layout…".

The visual CV editor's HTML preview always approximates "Cartella Classic"; the
"Real PDF preview" shows the selected layout.
