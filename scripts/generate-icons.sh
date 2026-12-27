#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ICONS_DIR="$ROOT_DIR/icons"

if ! command -v rsvg-convert >/dev/null 2>&1; then
  echo "Fehler: rsvg-convert ist nicht installiert (z. B. brew install librsvg)." >&2
  exit 1
fi

rsvg-convert -w 32  -h 32  "$ICONS_DIR/favicon.svg"       -o "$ICONS_DIR/favicon-32.png"
rsvg-convert -w 180 -h 180 "$ICONS_DIR/icon-maskable.svg" -o "$ICONS_DIR/apple-touch-icon.png"
rsvg-convert -w 192 -h 192 "$ICONS_DIR/icon.svg"          -o "$ICONS_DIR/icon-192.png"
rsvg-convert -w 512 -h 512 "$ICONS_DIR/icon.svg"          -o "$ICONS_DIR/icon-512.png"
rsvg-convert -w 192 -h 192 "$ICONS_DIR/icon-maskable.svg" -o "$ICONS_DIR/icon-maskable-192.png"
rsvg-convert -w 512 -h 512 "$ICONS_DIR/icon-maskable.svg" -o "$ICONS_DIR/icon-maskable-512.png"

echo "PNG-Icons erfolgreich aus SVG-Vorlagen erzeugt:"
ls -lh "$ICONS_DIR"/*.png
