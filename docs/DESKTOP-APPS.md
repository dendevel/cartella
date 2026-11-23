# Building and distributing the desktop apps

The app is an Electron shell around the existing backend and frontend (`desktop/`).
There are three variants, each bundling a slim TeX distribution (TinyTeX), so no LaTeX
installation is needed on the user's machine:

| System | File | Guide |
| --- | --- | --- |
| macOS (Apple silicon) | `Cartella-<version>-arm64.dmg` | [INSTALLATION-MAC.md](INSTALLATION-MAC.md) |
| Windows 10/11 (x64) | `Cartella-<version>-Setup-x64.exe` | [INSTALLATION-WINDOWS.md](INSTALLATION-WINDOWS.md) |
| Debian/Ubuntu (x64) | `Cartella-<version>-amd64.deb` | [INSTALLATION-LINUX.md](INSTALLATION-LINUX.md) |

## Publishing a new version

1. On GitHub, go to **Releases** › *Draft a new release*, create a new tag such as
   `v0.3.0`, enter a title and click **Publish release**.
2. The **Build apps** workflow (`.github/workflows/release-apps.yml`) starts
   automatically. It first runs the tests on Linux, including the LaTeX tests with
   exactly the TinyTeX the app ships. Then it builds on a macOS, a Windows and a Linux
   runner in parallel and runs a smoke test against each finished app: it renders real
   PDFs with the bundled Node and TeX. The app version is taken from the tag.
3. After about 20–30 minutes the `.dmg`, `.exe`, `.deb` and the installation guides are
   attached to the release as downloads.

For a test build without a release: *Actions* › **Build apps** › *Run workflow*. The
version then comes from `desktop/package.json`, and the files are only available as
**Artifacts** of the workflow run (7 days).

## Costs

- **Actions minutes:** free and unlimited on GitHub's standard runners for public
  repositories. (For a private repository, 2,000 minutes a month are included on the
  Free plan; macOS minutes count ten times, Windows minutes twice. One release takes
  roughly 200 included minutes.) Normal pushes do not trigger a build.
- **Storage:** release downloads do not count towards artifact storage. Artifacts of
  test builds expire after 7 days.

## Building locally

TinyTeX is platform-specific, so each variant is built on its own system (on Windows in
Git Bash, with 7-Zip installed):

```
npm ci
desktop/scripts/prepare-tinytex.sh   # once; reused afterwards (desktop/.tinytex)
npm run dist:mac                     # or dist:win / dist:linux -> desktop/release/
```

## How the app works

- `desktop/src/main.ts` starts the Express backend inside the Electron process on
  `127.0.0.1` with a random port and opens it in the window. Requests with a foreign
  Host header are rejected (protection against DNS rebinding). CORS is off.
- Data lives in the app's user folder (`CARTELLA_DATA_DIR`, see `backend/src/config.ts`):
  - macOS: `~/Library/Application Support/Cartella/data`
  - Windows: `%APPDATA%\Cartella\data`
  - Linux: `~/.config/Cartella/data`
- LaTeX comes from the bundled `tinytex` folder in the app's resources. The required TeX
  packages are listed in `desktop/scripts/tex-packages.txt`. **If the templates start
  using a new LaTeX package, add it there.** Otherwise the backend tests in the workflow
  already fail.
- None of the apps is signed with a purchased certificate. macOS therefore asks for
  approval under *Privacy & Security* on first launch, and Windows shows the SmartScreen
  warning once. Signing could be added later via GitHub secrets in the workflow.
