"""Measure BPM, beat grid, bar starts, and strongest onset/drop using librosa.

Usage:
  python scripts/beats.py path/to/music.mp3 [--fps 60]

Note: Do NOT run with `python -I`, which breaks librosa's lazy_loader imports.
"""

import argparse
import sys
import numpy as np


def analyze(audio_path: str, fps: int = 60) -> None:
    try:
        import librosa
    except ImportError:
        print("Error: librosa is required (pip install librosa numpy).", file=sys.stderr)
        sys.exit(1)

    y, sr = librosa.load(audio_path, sr=None, mono=True)
    _, y_perc = librosa.effects.hpss(y)
    onset_env = librosa.onset.onset_strength(y=y_perc, sr=sr)
    tempo, beat_frames = librosa.beat.beat_track(onset_envelope=onset_env, sr=sr)

    bpm = float(np.atleast_1d(tempo)[0])
    beat_times = librosa.frames_to_time(beat_frames, sr=sr)
    if len(beat_times) == 0:
        print("No beats detected.", file=sys.stderr)
        sys.exit(1)

    # Estimate bar downbeat phase (0..3) from percussive onset strength at each beat frame.
    phase_scores = [0.0, 0.0, 0.0, 0.0]
    for idx, bf in enumerate(beat_frames):
        if bf < len(onset_env):
            phase_scores[idx % 4] += float(onset_env[bf])
    downbeat_phase = int(np.argmax(phase_scores))
    bar_starts = beat_times[downbeat_phase::4]

    # Estimate strongest drum drop: largest positive jump in 2-second RMS energy on a beat.
    rms = librosa.feature.rms(y=y_perc)[0]
    rms_times = librosa.frames_to_time(np.arange(len(rms)), sr=sr)
    hop_sec = float(rms_times[1] - rms_times[0]) if len(rms_times) > 1 else 512 / sr
    win = max(1, int(round(2.0 / hop_sec)))

    best_score = -1.0
    drop_time = float(bar_starts[0]) if len(bar_starts) else float(beat_times[0])
    for t in beat_times:
        i = int(np.searchsorted(rms_times, t))
        if i - win < 0 or i + win >= len(rms):
            continue
        before = float(np.mean(rms[i - win : i]))
        after = float(np.mean(rms[i : i + win]))
        jump = after - before
        if jump > best_score:
            best_score = jump
            drop_time = float(t)

    period = 60.0 / bpm
    print(f"File:       {audio_path}")
    print(f"BPM:        {bpm:.3f}")
    print(f"Period:     {period:.6f} s ({period * fps:.2f} frames @ {fps} fps)")
    print(f"Drop time:  {drop_time:.3f} s")
    print(f"Bar starts (first 8): {[round(float(x), 3) for x in bar_starts[:8]]}")
    print(f"Beat times (first 16): {[round(float(x), 3) for x in beat_times[:16]]}")
    print("\n// Paste into src/kit.tsx:")
    print(f"export const BPM = {bpm:.3f};")
    print(f"export const PERIOD = 60 / BPM;")
    print(f"export const DROP_SONG = {drop_time:.3f};")


def main() -> None:
    parser = argparse.ArgumentParser(description="Analyze BPM, bar starts, and drum drop with librosa.")
    parser.add_argument("audio", help="Path to music file (mp3, wav, flac, etc.)")
    parser.add_argument("--fps", type=int, default=60, help="Video frame rate (default: 60)")
    args = parser.parse_args()
    analyze(args.audio, args.fps)


if __name__ == "__main__":
    main()
