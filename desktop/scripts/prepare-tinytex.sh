#!/usr/bin/env bash
# Stages a minimal TeX distribution (TinyTeX + the packages the CV/cover
# letter templates need) at desktop/.tinytex, which electron-builder copies
# into the app's Resources. Idempotent: an existing staging dir is reused,
# only missing packages get installed. A staging dir for another platform
# (e.g. one created in the Linux devcontainer, then reused on a Mac) or one
# whose binaries don't run is replaced with a fresh download.
#
# Runs on macOS's stock bash 3.2 too (no bash 4+ features).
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

# PLATFORM names the TinyTeX download; BIN_GLOB matches the binary folder
# TeX Live creates for it under bin/ (only that one is accepted as reusable).
case "$(uname -s)-$(uname -m)" in
  Darwin-*) PLATFORM=darwin BIN_GLOB='*-darwin' ;; # universal-darwin
  Linux-x86_64) PLATFORM=linux-x86_64 BIN_GLOB='x86_64-linux' ;;
  Linux-aarch64 | Linux-arm64) PLATFORM=linux-arm64 BIN_GLOB='aarch64-linux' ;;
  MINGW* | MSYS* | CYGWIN*) PLATFORM=windows BIN_GLOB='win*' ;; # Git Bash on Windows
  *) echo "Unsupported platform: $(uname -s)-$(uname -m)" >&2; exit 1 ;;
esac

# Apple Silicon only runs signed code. TeX Live's binaries normally are;
# ad-hoc sign whatever isn't, so pdflatex & co. never get killed.
sign_mac_binaries() {
  [ "$PLATFORM" = darwin ] || return 0
  local f
  for f in "$DEST"/bin/$BIN_GLOB/*; do
    if [ -f "$f" ] && [ ! -L "$f" ] && file -b "$f" | grep -q 'Mach-O' && ! codesign -v "$f" 2>/dev/null; then
      codesign --force --sign - "$f"
    fi
  done
}

# Prints the binary folder of the staged TinyTeX if it is for this platform
# and its TeX binaries actually run; fails otherwise.
usable_bin() {
  local dir
  for dir in "$DEST"/bin/$BIN_GLOB; do
    if ls "$dir"/pdflatex* >/dev/null 2>&1 && "$dir/kpsewhich" --version >/dev/null 2>&1; then
      echo "$dir"
      return 0
    fi
  done
  return 1
}

if [ -d "$DEST" ] && ! usable_bin >/dev/null; then
  found=$(ls "$DEST/bin" 2>/dev/null | tr '\n' ' ')
  echo "Existing $DEST is not usable on this system (binaries: ${found:-none}); replacing it."
  rm -rf "$DEST"
fi

if [ ! -d "$DEST" ]; then
  VERSION="${TINYTEX_VERSION:-}"
  if [ -z "$VERSION" ]; then
    # Plain variable instead of an array: with `set -u`, bash 3.2 (macOS)
    # treats an empty array expansion as an unbound variable.
    auth_header=""
    [ -n "${GITHUB_TOKEN:-}" ] && auth_header="Authorization: Bearer $GITHUB_TOKEN"
    VERSION=$(curl -fsSL ${auth_header:+-H "$auth_header"} https://api.github.com/repos/rstudio/tinytex-releases/releases/latest \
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
  sign_mac_binaries
fi

BIN=$(usable_bin) || { echo "The downloaded TinyTeX has no working binaries for $PLATFORM in $DEST/bin" >&2; exit 1; }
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

sign_mac_binaries

echo "TinyTeX ready: $DEST ($(du -sh "$DEST" | cut -f1))"
