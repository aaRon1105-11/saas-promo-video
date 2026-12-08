"""Measure the loudest-sample transient offset (in ms and frames) for SFX files.

Aligning the peak transient (rather than file start) with the visual click/cut frame
makes UI sound effects feel locked to the action.

Usage:
  python scripts/sfx-peak.py public/audio/sfx_*.mp3 [--fps 60]

Note: Do NOT run with `python -I`, which breaks librosa's lazy_loader imports.
"""

import argparse
import os
import sys
import numpy as np


def peak_offset(audio_path: str, fps: int = 60) -> tuple[float, int]:
    import librosa

    y, sr = librosa.load(audio_path, sr=None, mono=True)
    if len(y) == 0:
        return 0.0, 0
    idx = int(np.argmax(np.abs(y)))
    ms = (idx / sr) * 1000.0
    frames = round((idx / sr) * fps)
    return ms, frames


def main() -> None:
    parser = argparse.ArgumentParser(description="Find loudest-sample offset in ms for SFX files.")
    parser.add_argument("files", nargs="+", help="Audio files to scan")
    parser.add_argument("--fps", type=int, default=60, help="Video frame rate (default: 60)")
    args = parser.parse_args()

    try:
        import librosa  # noqa: F401
    except ImportError:
        print("Error: librosa is required (pip install librosa numpy).", file=sys.stderr)
        sys.exit(1)

    peak_map: dict[str, int] = {}
    for f in args.files:
        ms, frames = peak_offset(f, args.fps)
        name = os.path.basename(f)
        peak_map[name] = frames
        print(f"{name:24s}  peak @ {ms:7.2f} ms  ({frames:3d} frames @ {args.fps} fps)")

    print("\n// Paste into src/kit.tsx:")
    print(f"export const PEAK{args.fps}: Record<string, number> = {{")
    for k, v in peak_map.items():
        print(f'  "{k}": {v},')
    print("};")


if __name__ == "__main__":
    main()
