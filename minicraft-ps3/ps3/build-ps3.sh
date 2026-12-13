#!/usr/bin/env bash
set -euo pipefail

# Builds minicraft_ps3.self and minicraft_ps3.pkg using the official PS3Dev Docker image.
# Requires Docker Desktop (no local PSL1GHT installation needed).

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

echo "Building MiniCraft PS3 Homebrew (.self & .pkg) via Docker..."
docker run --rm --platform linux/amd64 \
  -v "$ROOT_DIR":/src \
  -w /src/ps3 \
  flipacholas/ps3devextra \
  bash -c "make pkg"

echo "Done! Copy ps3/minicraft_ps3.pkg (and optional server.cfg) to a FAT32 USB stick for your PS3."
