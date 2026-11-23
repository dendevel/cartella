#!/usr/bin/env bash
# Stages a minimal TeX distribution (TinyTeX + the packages the CV/cover
# letter templates need) at desktop/.tinytex, which electron-builder copies
# into the app's Resources. Idempotent: an existing staging dir is reused,
# only missing packages get installed.
#
# The package list (scripts/tex-packages.txt) was derived by running the
# backend's render tests and the smoke test against a bare TinyTeX and adding
# whatever LaTeX reported missing. When the templates start using a new
# package, add it there.
#
# TINYTEX_VERSION pins a release (e.g. v2026.09); default is the latest one.
# A pinned release stops working once CTAN moves on to the next TeX Live
# year (tlmgr refuses to install from a newer repository), hence "latest".
set -euo pipefail

cd "$(dirname "$0")/.."
DEST="$PWD/.tinytex"

case "$(uname -s)-$(uname -m)" in
  Darwin-*) PLATFORM=darwin ;;
  Linux-x86_64) PLATFORM=linux-x86_64 ;;
  Linux-aarch64 | Linux-arm64) PLATFORM=linux-arm64 ;;
  MINGW* | MSYS* | CYGWIN*) PLATFORM=windows ;; # Git Bash on Windows
  *) echo "Unsupported platform: $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac

if ! ls "$DEST"/bin/*/pdflatex* >/dev/null 2>&1; then
  VERSION="${TINYTEX_VERSION:-}"
  if [ -z "$VERSION" ]; then
    auth=()
    [ -n "${GITHUB_TOKEN:-}" ] && auth=(-H "Authorization: Bearer $GITHUB_TOKEN")
    VERSION=$(curl -fsSL "${auth[@]}" https://api.github.com/repos/rstudio/tinytex-releases/releases/latest \
      | sed -n 's/.*"tag_name": *"\([^"]*\)".*/\1/p' | head -1)
  fi
  [ -n "$VERSION" ] || { echo "Could not determine the TinyTeX version" >&2; exit 1; }

  echo "Downloading TinyTeX $VERSION ($PLATFORM) ..."
  tmp=$(mktemp -d)
  if [ "$PLATFORM" = windows ]; then
    # Windows releases come as a zip (older) or a self-extracting 7z .exe
    # (newer); 7-Zip unpacks both.
    base="https://github.com/rstudio/tinytex-releases/releases/download/$VERSION"
    for asset in "TinyTeX-1-windows-$VERSION.exe" "TinyTeX-1-windows-$VERSION.zip" "TinyTeX-1-$VERSION.zip"; do
      if curl -fsSL -o "$tmp/archive" "$base/$asset"; then break; fi
      rm -f "$tmp/archive"
    done
    [ -f "$tmp/archive" ] || { echo "No TinyTeX archive for Windows found in $VERSION" >&2; exit 1; }
    7z x -y -bd -o"$tmp/out" "$tmp/archive" >/dev/null
  else
    mkdir "$tmp/out"
    curl -fsSL "https://github.com/rstudio/tinytex-releases/releases/download/$VERSION/TinyTeX-1-$PLATFORM-$VERSION.tar.xz" \
      | tar -xJ -C "$tmp/out"
  fi
  # The archive holds a single (hidden) top-level folder, e.g. .TinyTeX.
  src=$(find "$tmp/out" -mindepth 1 -maxdepth 1 -type d | head -1)
  rm -rf "$DEST"
  mv "$src" "$DEST"
  rm -rf "$tmp"
fi

BIN=$(ls -d "$DEST"/bin/* | head -1)
tlmgr() {
  if [ "$PLATFORM" = windows ]; then
    cmd //c "$(cygpath -w "$BIN/tlmgr.bat")" "$@"
  else
    "$BIN/tlmgr" "$@"
  fi
}
# The repository can carry a newer tlmgr than the release ships with; tlmgr
# then refuses every install until it has updated itself.
tlmgr update --self
# shellcheck disable=SC2046
tlmgr install $(grep -v '^\s*#' scripts/tex-packages.txt | tr -d '\r')
rm -rf "$DEST/tlpkg/backups"

if [ "$PLATFORM" = darwin ]; then
  # Apple Silicon only runs signed code. TeX Live's binaries normally are;
  # ad-hoc sign whatever isn't, so pdflatex & co. never get killed.
  for f in "$BIN"/*; do
    if [ -f "$f" ] && [ ! -L "$f" ] && file -b "$f" | grep -q 'Mach-O' && ! codesign -v "$f" 2>/dev/null; then
      codesign --force --sign - "$f"
    fi
  done
fi

echo "TinyTeX ready: $DEST ($(du -sh "$DEST" | cut -f1))"
