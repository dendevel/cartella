# Changelog

All notable changes to Cartella are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Fixed

- Local desktop builds: `prepare-tinytex.sh` works with macOS's stock bash
  and replaces a TinyTeX staged for another platform (e.g. in the Linux
  devcontainer). `npm run dist:*` now stops early when TinyTeX for the
  target is missing instead of building an app without LaTeX, and such an
  app shows a clear message at startup instead of a stack trace (#19).

### Security

- `npm run dev` binds the backend to 127.0.0.1 instead of all network
  interfaces, so the API is no longer reachable from the local network
  while developing (set `HOST` to override) (#24).
- All data stores check that file paths stay inside the data directory,
  as a second line of defense behind the existing ID validation (#24).
- Parsing free-text date ranges can no longer be slowed down by very long
  input (ReDoS) (#24).
- Updated test tooling (vitest 5, ws) to versions without known
  vulnerabilities (#21, #24).

## [1.0.0] - 2026-11-25

### Added

- Guide for creating your own CV layouts, with an example layout
  ([docs/CREATING-LAYOUTS.md](docs/CREATING-LAYOUTS.md)) (#1).
- Contributing guide and security policy with private vulnerability
  reporting (#3).
- This changelog.
- Skip the optional cover letter step of an application ("Skip" on the
  overview, "Continue without cover letter" in the editor), so the CV
  becomes the next step (#18).

### Changed

- Updated dependencies: zod 4 (#8), Vite 6 (#9), Electron 44.9 (#7),
  React Router 7 (#15), multer 2.5 (#14), concurrently 9.2.5 and
  shell-quote 1.12 (#13), body-parser 1.20.9 (#11), qs 6.16.2 (#5),
  fast-uri 3.1.9 (#6), undici (#4) and source-map-js 1.2.4 (#12).

### Fixed

- Layout manifest validation with zod 4: theme colors were no longer typed
  correctly, which broke the backend and desktop builds (#16).

[Unreleased]: https://github.com/dendevel/cartella/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/dendevel/cartella/releases/tag/v1.0.0
