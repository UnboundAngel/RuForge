#!/usr/bin/env bash
# Linux beta build (x86_64, .AppImage + .deb). Meant to run inside WSL2 Ubuntu 22.04 so the
# binaries link against glibc 2.35, the oldest baseline the beta supports. From Windows use
# scripts/build-linux-wsl.ps1, from a newer Linux host scripts/build-linux-docker.sh; both call this.
# --signed refuses to run on glibc newer than 2.35.
#
#   scripts/build-linux.sh              unsigned: no updater artifacts, no key needed
#   scripts/build-linux.sh --signed     signed: needs TAURI_SIGNING_PRIVATE_KEY_PATH (or
#                                       TAURI_SIGNING_PRIVATE_KEY) plus
#                                       TAURI_SIGNING_PRIVATE_KEY_PASSWORD in the environment
#
# The repo is rsynced to ext4 (~/ruforge-linux-build) because builds on /mnt/d are slow.
# Artifacts land in dist-linux/ in the repo (gitignored). Games is always stripped: the beta
# ships without it, same switch as build-signed-windows.ps1 -NoGames.
set -euo pipefail

SIGNED=0
for arg in "$@"; do
  case "$arg" in
    --signed) SIGNED=1 ;;
    -h|--help) sed -n '2,14p' "$0"; echo "Hint: that was the usage; rerun with --signed for the signed build or no flag for unsigned."; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; echo "Hint: only --signed is accepted; rerun scripts/build-linux.sh with it or with no arguments." >&2; exit 2 ;;
  esac
done

HINT="The Linux build stopped before finishing (errors above); fix the cause and rerun scripts/build-linux.sh."
trap 'code=$?; if [ "$code" -ne 0 ]; then echo "Hint: $HINT" >&2; fi' EXIT

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="${RUFORGE_LINUX_WORKDIR:-$HOME/ruforge-linux-build}"
OUT="$SRC/dist-linux"

if [ "$(uname -s)" != "Linux" ]; then
  HINT="This script only runs on Linux; on Windows run scripts/build-linux-wsl.ps1 instead."
  echo "not Linux" >&2
  exit 2
fi

# glibc check: building on anything newer than 2.35 makes the beta fail on Ubuntu 22.04.
glibc="$(ldd --version | head -n1 | grep -oE '[0-9]+\.[0-9]+$' || true)"
if [ -n "$glibc" ] && [ "$(printf '%s\n2.35\n' "$glibc" | sort -V | tail -n1)" != "2.35" ]; then
  if [ "$SIGNED" = "1" ]; then
    HINT="A signed build must link against glibc 2.35 or older; run scripts/build-linux-docker.sh --signed (Ubuntu 22.04 container) or scripts/build-linux-wsl.ps1 -Signed from Windows."
    echo "build host glibc is $glibc, newer than the 2.35 baseline; the release would not run on Ubuntu 22.04" >&2
    exit 1
  fi
  echo "warning: build host glibc is $glibc, newer than the 2.35 baseline; the result will not run on Ubuntu 22.04" >&2
fi
if [ "$SIGNED" = "1" ] && [ -z "$glibc" ]; then
  HINT="Could not read the build host glibc version, so a signed build cannot prove the 2.35 baseline; run scripts/build-linux-docker.sh --signed instead."
  echo "glibc version unknown" >&2
  exit 1
fi

if [ "$SIGNED" = "1" ]; then
  if [ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" ]; then
    if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PATH:-}" ] || [ ! -f "$TAURI_SIGNING_PRIVATE_KEY_PATH" ]; then
      HINT="No signing key found; set TAURI_SIGNING_PRIVATE_KEY_PATH to the key file (Angel's machine only) or build unsigned without --signed."
      echo "missing signing key" >&2
      exit 1
    fi
    TAURI_SIGNING_PRIVATE_KEY="$(cat "$TAURI_SIGNING_PRIVATE_KEY_PATH")"
    export TAURI_SIGNING_PRIVATE_KEY
  fi
  echo "Signing with the key from the environment (password is not printed)."
else
  unset TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD TAURI_SIGNING_PRIVATE_KEY_PATH
fi

SUDO=""; [ "$(id -u)" -ne 0 ] && SUDO="sudo"
need_apt=()
for pkg in build-essential curl wget file rsync patchelf libwebkit2gtk-4.1-dev libgtk-3-dev \
  libayatana-appindicator3-dev librsvg2-dev libssl-dev libdbus-1-dev libxdo-dev libasound2-dev pkg-config; do
  dpkg -s "$pkg" >/dev/null 2>&1 || need_apt+=("$pkg")
done
if [ "${#need_apt[@]}" -gt 0 ]; then
  echo "Installing system packages: ${need_apt[*]}"
  $SUDO apt-get update
  $SUDO apt-get install -y "${need_apt[@]}"
fi
if ! command -v cargo >/dev/null 2>&1 && [ -f "$HOME/.cargo/env" ]; then . "$HOME/.cargo/env"; fi
if ! command -v cargo >/dev/null 2>&1; then
  echo "Installing Rust (rustup, stable)"
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal
  . "$HOME/.cargo/env"
fi
if ! command -v node >/dev/null 2>&1; then
  echo "Installing Node 22 (NodeSource)"
  curl -fsSL https://deb.nodesource.com/setup_22.x | $SUDO bash -
  $SUDO apt-get install -y nodejs
fi

mkdir -p "$WORK"
echo "Syncing $SRC to $WORK"
# .git stays behind (vite falls back to revision "unknown"); caches survive between runs.
rsync -a --delete \
  --exclude '/.git' --exclude 'node_modules' --exclude '/dist' --exclude '/dist-linux' \
  --exclude '/src-tauri/target' --exclude '/website/dist' --exclude '/website/.astro' --exclude '/website/public/*.mp4' --exclude '/website/.wrangler' --exclude '/.screenshots' \
  "$SRC/" "$WORK/"

cd "$WORK"
npm ci --no-audit --no-fund
# The app imports website components; their tsconfig extends astro.
(cd website && npm ci --no-audit --no-fund)

# Games stays out of the beta (build.rs drops the cfg, vite swaps in the stub).
export RUFORGE_PUBLIC_BUILD=1
# linuxdeploy is itself an AppImage and WSL has no FUSE.
export APPIMAGE_EXTRACT_AND_RUN=1
# linuxdeploy's bundled strip chokes on newer .relr.dyn sections.
export NO_STRIP=true

if [ "$SIGNED" = "1" ]; then
  CONFIG='{}'
else
  CONFIG='{"bundle":{"createUpdaterArtifacts":false}}'
fi
# `npm run build` runs as the tauri beforeBuildCommand.
npx tauri build --bundles deb,appimage --config "$CONFIG"

VERSION="$(node -p "require('./package.json').version")"
BUNDLE="$WORK/src-tauri/target/release/bundle"
rm -rf "$OUT"
mkdir -p "$OUT"
copied=()
for f in \
  "$BUNDLE/appimage/RuForge_${VERSION}_amd64.AppImage" \
  "$BUNDLE/appimage/RuForge_${VERSION}_amd64.AppImage.sig" \
  "$BUNDLE/deb/RuForge_${VERSION}_amd64.deb" \
  "$BUNDLE/deb/RuForge_${VERSION}_amd64.deb.sig"; do
  if [ -f "$f" ]; then cp "$f" "$OUT/"; copied+=("$(basename "$f")"); fi
done

for need in "RuForge_${VERSION}_amd64.AppImage" "RuForge_${VERSION}_amd64.deb"; do
  if [ ! -f "$OUT/$need" ]; then
    HINT="The build finished but $need is missing from the bundle folder; read the tauri output above for the bundler error."
    echo "missing $need" >&2
    exit 1
  fi
done
if [ "$SIGNED" = "1" ] && [ ! -f "$OUT/RuForge_${VERSION}_amd64.AppImage.sig" ]; then
  HINT="The signed build made no .AppImage.sig; check the signing key and password, then rerun with --signed."
  echo "missing AppImage .sig" >&2
  exit 1
fi
if [ "$SIGNED" = "1" ] && [ ! -f "$OUT/RuForge_${VERSION}_amd64.deb.sig" ]; then
  echo "warning: no .deb.sig was produced, so .deb users cannot self-update; the updater.json deb entry will be skipped" >&2
fi

echo
echo "Artifacts in $OUT:"
(cd "$OUT" && sha256sum "${copied[@]}")
if [ "$SIGNED" = "1" ]; then
  HINT="The signed Linux build passed and the files are in dist-linux/; next run node scripts/linux-updater-entry.mjs, then attach the .AppImage and .deb to the draft GitHub release per the release skill."
else
  HINT="The unsigned Linux build passed and the files are in dist-linux/ (beta test only, no updater artifacts); a release needs rerunning with --signed on Angel's machine."
fi
echo "Hint: $HINT"
trap - EXIT
