#!/usr/bin/env bash
# Linux beta build from any Linux host with Docker: runs scripts/build-linux.sh inside an
# ubuntu:22.04 container so the binaries link against glibc 2.35 even when the host is newer.
# The repo is mounted at /src; artifacts land in dist-linux/ in the repo and are handed back to
# your user. Rust, the cargo cache and the build tree live in the docker volume
# ruforge-linux-build-home, so reruns are incremental. Does NOT push or upload anything.
#
#   scripts/build-linux-docker.sh              unsigned: no updater artifacts, no key needed
#   scripts/build-linux-docker.sh --signed     signed: needs TAURI_SIGNING_PRIVATE_KEY_PATH (or
#                                              TAURI_SIGNING_PRIVATE_KEY); the password comes from
#                                              TAURI_SIGNING_PRIVATE_KEY_PASSWORD or a prompt
set -euo pipefail

SIGNED=0
for arg in "$@"; do
  case "$arg" in
    --signed) SIGNED=1 ;;
    -h|--help) sed -n '2,11p' "$0"; echo "Hint: that was the usage; rerun with --signed for the signed build or no flag for unsigned."; exit 0 ;;
    *) echo "unknown argument: $arg" >&2; echo "Hint: only --signed is accepted; rerun scripts/build-linux-docker.sh with it or with no arguments." >&2; exit 2 ;;
  esac
done

SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
IMAGE="ubuntu:22.04"
VOLUME="ruforge-linux-build-home"

if ! command -v docker >/dev/null 2>&1 || ! docker info >/dev/null 2>&1; then
  echo "docker is not installed or this user cannot reach the daemon" >&2
  echo "Hint: install Docker and add yourself to the docker group (sudo usermod -aG docker \$USER, then log in again), then rerun scripts/build-linux-docker.sh." >&2
  exit 1
fi

env_flags=()
build_flags=()
if [ "$SIGNED" = "1" ]; then
  if [ -z "${TAURI_SIGNING_PRIVATE_KEY:-}" ]; then
    if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PATH:-}" ] || [ ! -f "$TAURI_SIGNING_PRIVATE_KEY_PATH" ]; then
      echo "missing signing key" >&2
      echo "Hint: set TAURI_SIGNING_PRIVATE_KEY_PATH to the key file (Angel's machine only) or build unsigned without --signed." >&2
      exit 1
    fi
    # The host path means nothing inside the container, so the key crosses as its contents.
    TAURI_SIGNING_PRIVATE_KEY="$(cat "$TAURI_SIGNING_PRIVATE_KEY_PATH")"
  fi
  if [ -z "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ] && [ -t 0 ]; then
    read -rsp "Signing key password (Enter if none): " TAURI_SIGNING_PRIVATE_KEY_PASSWORD
    echo
  fi
  export TAURI_SIGNING_PRIVATE_KEY TAURI_SIGNING_PRIVATE_KEY_PASSWORD
  # -e NAME without a value copies it from this environment, so the key never shows in ps.
  env_flags+=(-e TAURI_SIGNING_PRIVATE_KEY)
  [ -n "${TAURI_SIGNING_PRIVATE_KEY_PASSWORD:-}" ] && env_flags+=(-e TAURI_SIGNING_PRIVATE_KEY_PASSWORD)
  build_flags+=(--signed)
fi

# build-linux.sh installs its own apt packages, Rust and Node; the base image only lacks the
# certificates and curl those downloads need. Files the root container writes go back to the host user.
INNER='set -u
apt-get update -qq
apt-get install -y -qq ca-certificates curl >/dev/null
code=0
bash /src/scripts/build-linux.sh "$@" || code=$?
[ -d /src/dist-linux ] && chown -R "$HOST_UID:$HOST_GID" /src/dist-linux
exit "$code"'

echo "Building in $IMAGE from $SRC ($([ "$SIGNED" = "1" ] && echo signed || echo unsigned))"
code=0
docker run --rm --platform linux/amd64 \
  -v "$SRC:/src" \
  -v "$VOLUME:/root" \
  -e DEBIAN_FRONTEND=noninteractive \
  -e TZ=Etc/UTC \
  -e HOST_UID="$(id -u)" \
  -e HOST_GID="$(id -g)" \
  "${env_flags[@]}" \
  "$IMAGE" bash -c "$INNER" build "${build_flags[@]}" || code=$?

if [ "$code" -ne 0 ]; then
  echo "Hint: The Linux build in Docker failed with code $code (errors above); fix the build error and rerun scripts/build-linux-docker.sh." >&2
  exit "$code"
fi
if [ "$SIGNED" = "1" ]; then
  echo "Hint: The signed Linux build passed and the files are in $SRC/dist-linux; next run node scripts/linux-updater-entry.mjs."
else
  echo "Hint: The unsigned Linux build passed and the files are in $SRC/dist-linux (beta test only, no updater artifacts)."
fi
