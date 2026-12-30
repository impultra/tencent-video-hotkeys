#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

VERSION="$(python3 -c 'import json; print(json.load(open("manifest.json", encoding="utf-8"))["version"])')"
OUT_DIR="$ROOT_DIR/dist"
OUT_ZIP="$OUT_DIR/tencent-video-hotkeys-v${VERSION}.zip"

mkdir -p "$OUT_DIR"
rm -f "$OUT_ZIP"

zip -q -r "$OUT_ZIP" \
  manifest.json \
  background.js \
  bridge.js \
  content.js \
  popup.html \
  popup.js \
  welcome.html \
  welcome.js \
  icons/icon-16.png \
  icons/icon-32.png \
  icons/icon-48.png \
  icons/icon-128.png \
  -x "*.DS_Store"

echo "Built: $OUT_ZIP"
unzip -l "$OUT_ZIP"
