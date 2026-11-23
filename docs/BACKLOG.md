# Backlog — Cartella

Source of truth for user stories and acceptance criteria. Maintained by the
`cartella-requirements` agent (see `.claude/agents/cartella-requirements.md`
in the repo root).

Status tags: `[ ]` open · `[~]` in progress · `[x]` done.
Phase tags: `MVP` (phase 1) · `P2` (attachments & documents) · `P3` (layout & theme editor) · `P4` (new sections & polish).

---

## Epic A — Profiles

### A1 — Create a profile with personal data `[x]` `MVP`
As a user I want to create a profile with personal data (name, address, contact) so that my master data is ready for applications.
- [x] `POST /api/profiles` creates a profile with an empty `baseCv`.
- [x] The `PersonalData` form covers all fields of `PersonalData` (name, address, email, phone, LinkedIn, Xing, GitHub).
- [x] Saving requires at least first and last name.

### A2 — Multiple profiles `[x]` `MVP`
As a user I want to create several profiles so that the app is not hard-coded to one person.
- [x] `ProfileListPage` shows all profiles, even if only one exists.
- [x] No part of the data model or API assumes a fixed profile ID.

### A3 — Base CV per profile `[x]` `MVP`
As a user I want to maintain a base CV per profile so that I do not rewrite it for every application.
- [x] `GET/PUT /api/profiles/:id/cv` reads/writes `profile.baseCv`.
- [x] A profile can be pre-filled with a complete sample CV (golden fixture). Implemented in `backend/src/scripts/seedGoldenFixture.ts` (`npm run seed -w backend`). The content is invented sample data ("Max Mustermann"); real personal data never belongs in the repository, only in the git-ignored `data/` directory.

### A4 — Edit personal data later + profile photo `[x]` `P4`
As a user I want to change my personal data after creating the profile and add a photo so that the CV and its header stay up to date.
- [x] `PUT /api/profiles/:id/personal-data` updates `personalData` and keeps `displayName` in sync.
- [x] `PUT/GET/DELETE /api/profiles/:id/photo`: JPEG/PNG up to 5 MB, checked by magic bytes (not by the client MIME type), stored server-side under a fixed name `data/profiles/<id>/photo.jpg|png`.
- [x] `renderCv` embeds the photo via `\roundpic`; `PersonalData.photoPath` is deliberately unused (unvalidated client path → local-file-read risk).
- [x] Editing in the visual editor via "✎ Personal data & photo" (B5).

---

## Epic B — CV editor

### B1 — Edit existing sections `[x]` `MVP`
As a user I want to edit the existing sections (experience, education, skills, languages, certificates, soft skills, intro) so that the CV stays current.
- [x] A working editor exists for each of the 7 `CvSectionType`s (`customList` deliberately excluded, see B2).
- [x] Changes are only persisted after an explicit "Save" (no autosave per keystroke).

### B2 — Add new sections/categories `[x]` `P4`
As a user I want to add new, freely named sections/categories so that I am not limited to predefined types.
- [x] `AddSectionMenu` creates a new `customList` or `textBlock` section with a custom title (DE+EN).
- [x] The new section appears immediately in the `CvSectionBoard` and is editable.

### B3 — Reorder/show/hide sections `[x]` `P4`
As a user I want to reorder sections and show/hide them so that I can adapt the structure flexibly.
- [x] Drag-and-drop between sidebar and main column changes `column` and order.
- [x] Sections with `enabled:false` do not appear in the rendered PDF. (already done since B1/the CV generator)

### B4 — Display style per group `[x]` `MVP`
As a user I want to pick a display style (dots, bars, tags, text, …) individually for every list-like group (not only skills, but also languages, custom lists etc.) instead of one global switch.
- [x] `EntryGroup.displayStyle` supports `dots | bars | tags | text | bullets`. (from B1)
- [x] `EntryGroupEditor` offers a dropdown per group, no global switch. (from B1, `EntryListEditor.tsx`)
- [x] `\skilldots{n}`/`\skillbars{n}` in the private `.sty` copy replace the global `\ifskillbars` switch for generated code.
- [x] Applies uniformly to `skills` categories, `languages` and `customList` groups (shared `renderEntries()` helper).

### B5 — Visual CV editor `[x]` `P4`
As a user I want to see the CV as it looks as a PDF and edit and move elements directly in it, so that I do not have to switch between form and PDF.
- [x] HTML preview in the PDF's layout (header, sidebar, main column, photo), switchable DE/EN; default view in the profile and application CV editors, the classic form remains available.
- [x] Per section: ✎ opens the existing section editor in the side panel (changes show live in the preview), ⠿ drag-and-drop within/between columns, ◉ show/hide, 🗑 remove (with confirmation).
- [x] "Echte PDF-Vorschau" (real PDF preview) renders the current, even unsaved state via `POST /api/profiles/:id/cv/preview` with the LaTeX pipeline (nothing is persisted).
- [x] Entries (languages, skills, lists) have note fields DE/EN and the level option "–" (no level).
- [x] Persisting still only happens via explicit "Save" (fixed bar at the bottom).

### B6 — Sections fit into either column (bug) `[x]` `P4`
As a user I want no section to overflow its column so that the PDF looks clean, even after moving sections to the other column.
- [x] Languages, certificates, personal data, experience, education and skill groups use column-relative widths (`tabularx`/`\linewidth`) instead of fixed fractions of `\textwidth`/`\leftcolwidth`.
- [ ] Open: experience in the narrow sidebar stays within the column but is very cramped (the date column takes a lot of width).

---

## Epic C — Application & cover letter

### C1 — New application with employer/position/language `[x]` `MVP`
As a user I want to enter employer, position and language when creating an application so that it is pre-filled correctly.
- [x] `NewApplicationWizard` asks for `employer`, `position`, `language`.
- [x] `POST /api/profiles/:id/applications` creates the application with the default layout/theme.

### C2 — Optional cover letter `[x]` `MVP`
As a user I want to optionally write a cover letter (recipient/subject pre-filled from C1) so that I only have to write the paragraphs.
- [x] `CoverLetterEditor` fills `recipientCompany` from `application.employer` and `subject` from `application.position`.
- [x] An application without a cover letter stays fully functional (no forced input).

### C3 — Tailor the CV per application + copy back to the profile `[x]` `MVP`
As a user I want to adapt the CV for a single application without changing my profile, and optionally copy such an adaptation back to my profile if it turns out to be useful permanently.
- [x] "Tailor for this application" creates an independent copy (`cvOverride`); `profile.baseCv` stays unchanged.
- [x] "Reset to profile CV" deletes `cvOverride`.
- [x] "Copy into master data" ( `POST .../cv-override/promote-to-profile`) copies `cvOverride` to `profile.baseCv` and then deletes the override.
- [x] `GET .../effective-cv` returns `cvOverride ?? profile.baseCv`.

### C4 — Application history + editing later `[x]` `P4`
As a user I want to see all applications I created, reopen them and edit them later so that I can continue from saved drafts.
- [x] `GET /api/profiles/:id/applications` lists all applications, most recently edited first; `ApplicationListPage` shows status (cover letter present, CV tailored/from profile).
- [x] `PATCH /api/profiles/:id/applications/:applicationId` changes employer, position, language, layout/theme (validated against the layout registry); `DELETE` deletes the application.
- [x] `ApplicationDetailPage` is the hub for cover letter, CV and export; all "back" links of the sub-pages lead there (previously: an empty "new application" form, which made the draft seem lost).
- [x] After "create application" the user lands directly on the detail page.

### C5 — Save drafts safely `[x]` `P4`
As a user I want to save half-finished work and be warned before unsaved changes are lost.
- [x] CV editors, cover letter and application details show "unsaved changes" and warn when leaving (closing/reloading the tab and app links).
- [x] New cover letters are pre-filled with salutation and closing in the application's language so that a first draft can be saved right away.

### C6 — Guided application steps and visual cover letter `[x]` `P2`
As a user I want to see which steps of an application are done and edit the cover letter on a preview of the letter.
- [x] The application page shows four step tiles (details, cover letter, CV, documents & export) with progress; a step bar links the sub-pages.
- [x] The CV step is done once tailored or confirmed (`cvReviewedAt`); export is done after the first download (`exportedAt`).
- [x] Visual cover letter editor: clicking a part of the letter preview opens its fields; `POST .../cover-letter/preview` renders the real PDF.

---

## Epic D — Attachments

### D1 — Store attachments in the profile `[~]` `P2`
As a user I want to store files such as references in the profile so that I can reuse them.
- [x] Upload accepts PDF only, with a size limit (e.g. 10 MB).
- [ ] Real reference PDFs as first test data — postponed: no source files in this checkout.

### D2 — Assign attachments to an application `[x]` `P2`
As a user I want to assign stored attachments to an application when needed.
- [x] Attachments appear as a source in the `DocumentsWorkspace` of an application of the same profile. (already covered by F1/F2)
- [x] `certificates` entries can optionally link an `attachmentId`.

---

## Epic E — Layout & design

### E1 — Layout selection (future-proof) `[x]` `P3`
As a user I want to choose between available layouts (currently only the existing template) so that future layouts can be added without rebuilding the app.
- [x] `GET /api/layouts` drives `LayoutPicker`, no hard-coded options in the frontend.
- [x] Layouts are discovered from folders against a versioned interface (`docs/LAYOUTS.md`); the built-in one is `cartella-classic`.

### E2 — Theme editor for concrete colour values `[x]` `P3`
As a user I want to not only pick one of the 7 existing colour themes but edit their concrete colour values in a theme editor (and save them as my own theme) so that the application matches my taste or the company exactly.
- [x] The 7 existing `\DeclareOption` presets are seeded as `builtIn:true` themes with their current colour values. (from E1)
- [x] "Duplicate" forks a `builtIn` theme into an own, editable theme.
- [x] `ThemeEditor` offers a colour field per `ThemeColors` key; saving only for `builtIn:false` themes.
- [x] The generator emits `\definecolor{...}` per theme colour instead of choosing `\DeclareOption` names. (Known limitation without current effect: the secondary colours/sizes not contained in `ThemeColors` from 4 of the 7 presets — `material*` colours for `\bubblediagram`, `\iconsize` — are no longer set; verified that the generator does not call these macros anywhere.)

---

## Epic F — Documents & export

### F1 — Document overview `[x]` `P2`
As a user I want to see all available documents of an application (CV, cover letter, attachments) in one place.
- [x] `GET .../documents/sources` lists CV availability, cover letter availability and all profile attachments.

### F2 — Drag-and-drop bundles `[x]` `P2`
As a user I want to assemble documents into one or more named PDF bundles via drag-and-drop.
- [x] `DocumentsWorkspace` allows dragging sources into any number of `BundleCard`s.
- [x] The order within a bundle can be changed and determines the PDF page order.

### F3 — Custom file name per bundle `[x]` `P2`
As a user I want to give each bundle its own file name.
- [x] `outputFileName` is editable and used for the download.

### F4 — One combined or several separate PDFs `[x]` `MVP` (basic) / `P2` (complete)
As a user I want to export either one combined PDF or several separate PDFs.
- [x] MVP: one implicit bundle `[cv, coverLetter]`, export via `pdf-lib`.
- [x] P2: any number of user-defined bundles, see F2/F3.
- [x] Download saves unsaved bundle changes first; sources that could not be included (missing, password-protected, unreadable) are reported via `X-Cartella-Skipped-Sources` and shown as a warning. PDFs with only an owner password are included.

---

## Epic G — Multilingual content

### G1 — Language choice throughout `[x]` `MVP`
As a user I want to choose the language throughout the process so that CV and cover letter are generated consistently in one language.
- [x] `application.language` controls both the CV job name/`\forceenglish` render and the (single-language) cover letter generation. (`documentExport.ts` passes `application.language` to `renderCvToPdf`/`renderCoverLetterToPdf`, both use it for `\forceenglish`/`-usepretex`.)

---

## Epic I — Delivery

### I1 — Desktop apps `[x]`
As a user I want to install the app as a normal desktop app without setting up Node, LaTeX or a dev server.
- [x] The Electron app (`desktop/`) starts backend + frontend locally on `127.0.0.1` with a random port; Host header check, no CORS.
- [x] User data lives in the app's user-data folder (`CARTELLA_DATA_DIR`), e.g. `~/Library/Application Support/Cartella/data` on macOS, not inside the app.
- [x] TinyTeX with the required packages (`desktop/scripts/tex-packages.txt`) is bundled; no installed LaTeX needed.
- [x] A GitHub Actions workflow (on a published release, or manually) tests on Linux, builds the macOS `.dmg`, Windows `.exe` and Debian `.deb` and checks each finished app with a smoke test (real PDFs with the bundled Node + TeX).
- [x] Installation guides for users: `docs/INSTALLATION-MAC.md`, `docs/INSTALLATION-WINDOWS.md`, `docs/INSTALLATION-LINUX.md`.

---

## Epic H — Development process

### E3 — Layout interface and own layout `[x]` `P3`
As a user I want to use different CV/cover-letter layouts, including ones others wrote, and install them directly in the app, so that I am not tied to one look; and the built-in look should be Cartella's own work so the whole app is under one license.
- [x] A layout is a folder with `layout.json` (id, names, license, classes, columns, photo support, colour slots, theme presets) and LaTeX classes; no app code (`docs/LAYOUTS.md`).
- [x] Cartella generates `main.tex` in a fixed, versioned command vocabulary (API v1); the layout's classes decide the look.
- [x] Built-in layouts in `backend/layouts/`, user layouts in `<data dir>/layouts/`, picked up without a restart; broken folders are listed as problems.
- [x] "CV designs" installs a layout from a .zip (validated, test-rendered) and removes user layouts that no application uses.
- [x] Theme colours are per layout colour slot; the theme editor shows the layout's slots.
- [x] TeX runs without shell escape and with `openin_any=p`/`openout_any=p`.
- [x] "Cartella Classic" re-implements the previous look from scratch; the Simple Hipster files are removed. Existing applications and custom themes move to it once at start.

### H1 — Project agents `[x]`
As a developer (via Claude Code) I want project-specific requirements/code/review/test agents so that the app can be developed with a division of labour and quality checks.
- [x] `.claude/agents/cartella-requirements.md`, `cartella-code.md`, `cartella-review.md`, `cartella-test.md` exist in the repo root.

---

## Later / deliberately out of scope for now
- In-app AI assistants (e.g. automatic cover letter review) as an extension.
- Multi-user/auth, application status tracking.
