#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -lt 2 ]; then
  echo "Usage: $0 <input.mp4> <output.mp4>" >&2
  exit 1
fi

IN="$1"
OUT="$2"

# BT.709 limited range (tv) + LUFS normalization with brickwall limiter
# (single-pass loudnorm alone can overshoot true peak above 0 dBFS on compressed tracks).
ffmpeg -v error -y -i "$IN" \
  -vf "scale=in_range=full:out_range=tv,format=yuv420p" \
  -c:v libx264 -preset slow -crf 18 \
  -color_range tv -color_primaries bt709 -color_trc bt709 -colorspace bt709 \
  -af "loudnorm=I=-14.5:TP=-2:LRA=11,alimiter=limit=0.82:level=disabled" \
  -c:a aac -b:a 192k -ar 48000 \
  -movflags +faststart "$OUT"

echo "Exported social master: $OUT"
