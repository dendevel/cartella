# Contributing to Cartella

Thanks for your interest in Cartella!

## Issues

Bugs, ideas and planned work live in [GitHub issues](https://github.com/dendevel/cartella/issues).

- Before opening a new issue, please check whether one already exists.
- For bugs, describe the steps to reproduce, what you expected and what happened, and your
  platform (macOS, Windows, Linux, desktop app or local dev setup).
- Never attach real personal data (CVs, certificates, photos). Use invented sample data.
- Security problems go through [private vulnerability reporting](SECURITY.md), not issues.

## Pull requests

1. For larger changes, open an issue first so the approach can be discussed.
2. Set up the project as described in the [README](README.md#development).
3. Keep changes focused, and add or update tests where it makes sense.
4. Make sure `npm test`, `npm test -w frontend` and `npm run typecheck` pass.
5. If your change is visible to users, add a short entry under `## [Unreleased]` in
   [CHANGELOG.md](CHANGELOG.md) (Added, Changed, Fixed, Removed or Security).

By contributing you agree that your contribution is licensed under the
[AGPL-3.0-or-later](LICENSE), like the rest of Cartella.
