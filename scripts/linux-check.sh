#!/usr/bin/env bash
# Driven by scripts/linux-check.mjs, which prints the closing Hint line: on a Linux host it runs as
# `bash scripts/linux-check.sh <repo path>` as the current user, on Windows it is fed to
# `bash -s -- <repo path>` inside WSL as root.
# Syncs the Rust sources into the build tree and runs an incremental `cargo check`, then `cargo test --lib`.
# CARGO overrides the cargo binary (a wrapper that serializes builds, for example).
# Exit 90 means the toolchain is missing (the caller warns instead of failing).
set -eu
SRC="$1"
WORK="${RUFORGE_LINUX_WORKDIR:-$HOME/ruforge-linux-build}"
export CARGO_TARGET_DIR="${RUFORGE_LINUX_CHECK_TARGET:-$HOME/.cache/ruforge-linux-check-target}"
CARGO="${CARGO:-cargo}"
if ! command -v "$CARGO" >/dev/null 2>&1 && [ -f "$HOME/.cargo/env" ]; then . "$HOME/.cargo/env"; fi
command -v "$CARGO" >/dev/null 2>&1 || { echo "RUFORGE_MISSING: cargo not installed" >&2; exit 90; }
command -v rsync >/dev/null 2>&1 || { echo "RUFORGE_MISSING: rsync not installed" >&2; exit 90; }
pkg-config --exists webkit2gtk-4.1 || { echo "RUFORGE_MISSING: libwebkit2gtk-4.1-dev not installed (run scripts/build-linux.sh once)" >&2; exit 90; }
mkdir -p "$WORK/src-tauri" "$WORK/website/public" "$CARGO_TARGET_DIR"
rsync -a --delete --exclude target --exclude target-check --exclude node_modules --exclude binaries \
  "$SRC/src-tauri/" "$WORK/src-tauri/"
cp "$SRC/website/public/tools-v2.json" "$SRC/website/public/tools.json" "$WORK/website/public/"
[ -f "$SRC/LICENSE" ] && cp "$SRC/LICENSE" "$WORK/LICENSE"
# tauri-build checks frontendDist and every externalBin for the host triple; cargo check never runs them.
mkdir -p "$WORK/dist" "$WORK/src-tauri/binaries"
[ -f "$WORK/dist/index.html" ] || echo '<!doctype html>' > "$WORK/dist/index.html"
triple="$(rustc -vV | sed -n 's/^host: //p')"
for bin in yt-dlp ffmpeg ffprobe; do
  f="$WORK/src-tauri/binaries/$bin-$triple"
  [ -e "$f" ] || touch "$f"
done
cd "$WORK/src-tauri"
# Same public-build switch as build-linux.sh: Games stays out of the Linux build.
export RUFORGE_PUBLIC_BUILD=1
"$CARGO" check --workspace --all-targets --color never
"$CARGO" test --lib --color never
