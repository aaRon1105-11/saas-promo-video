#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <input.mp4> <output.mp4>" >&2
  exit 1
fi

IN="$1"
OUT="$2"

# Lightweight 720p30 muted embed for docs, READMEs, and landing pages.
ffmpeg -v error -y -i "$IN" \
  -vf "scale=720:-2,format=yuv420p" \
  -r 30 -c:v libx264 -preset slow -crf 25 -an \
  -movflags +faststart "$OUT"

echo "Exported web embed: $OUT"
