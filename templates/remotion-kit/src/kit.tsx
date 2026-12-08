import React from "react";
import { AbsoluteFill, Sequence, interpolate, spring, staticFile, useCurrentFrame } from "remotion";
import { Audio, Video } from "@remotion/media";

/* ---------- Timing (replace with measured values from scripts/beats.py) ---------- */
export const FPS = 60;
export const BPM = 120;
export const PERIOD = 60 / BPM;
export const DROP_SONG = 8.0; // seconds into the track where the main drop lands
export const AUDIO_START = 0; // seconds trimmed from the start of the music file
export const BEATF = PERIOD * FPS;

/** Absolute composition frame of beat k relative to the drop (k = 0). Fractional k allowed. */
export const beat = (k: number) => Math.round((DROP_SONG - AUDIO_START + k * PERIOD) * FPS);

/* ---------- Brand placeholders (customize per product) ---------- */
export const BRAND = {
  bg: "#070b14",
  surface: "#0f172a",
  surfaceElevated: "#162033",
  border: "rgba(255,255,255,0.10)",
  ink: "#ffffff",
  muted: "rgba(255,255,255,0.62)",
  accent: "#3b82f6",
  accentHover: "#60a5fa",
  success: "#22c55e",
  // Replace with @remotion/google-fonts or local FontFace() via delayRender/continueRender
  display: '"Inter", "Segoe UI", system-ui, sans-serif',
  text: '"Inter", "Segoe UI", system-ui, sans-serif',
};

/* ---------- Motion helpers ---------- */
export const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

/** Minimum-jerk profile: soft acceleration, soft settle, no dead stops mid-move. */
export const minJerk = (t: number) => {
  const x = clamp01(t);
  return x * x * x * (10 - 15 * x + 6 * x * x);
};

/** Critically damped spring 0..1 starting at `from`, settling over `dur` frames. */
export const sp = (frame: number, from: number, dur: number, damping = 200) =>
  frame < from
    ? 0
    : spring({
        frame: frame - from,
        fps: FPS,
        config: { damping, mass: 1, stiffness: 100 },
        durationInFrames: dur,
      });

export type Key = { f: number; v: number; dur?: number };

/**
 * Additive spring channel: starts at `v0`, then each key adds `(v_i - v_{i-1}) * sp(...)`.
 * Overlapping keys blend with continuous velocity so the camera never stops dead between moves.
 */
export const channel = (frame: number, v0: number, keys: Key[]) => {
  let prev = v0;
  let out = v0;
  for (const k of keys) {
    out += (k.v - prev) * sp(frame, k.f, k.dur ?? 48);
    prev = k.v;
  }
  return out;
};

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const tw = (f: number, a: number, b: number, from = 0, to = 1) =>
  interpolate(f, [a, b], [from, to], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

/* ---------- Timeline visibility gate ---------- */
/**
 * Mount-only visibility wrapper.
 * Why NOT <Sequence from={...}>? <Sequence from> resets `useCurrentFrame()` to 0 inside its children,
 * which breaks absolute-frame camera keys, global cursor event tables, and cross-layer timing.
 * Use <Show> for camera, cursor, and UI layers that share one global timeline.
 */
export const Show: React.FC<{ from: number; until?: number; children: React.ReactNode }> = ({
  from,
  until,
  children,
}) => {
  const frame = useCurrentFrame();
  if (frame < from || (until !== undefined && frame > until)) return null;
  return <>{children}</>;
};

/* ---------- Masked word reveal ---------- */
export const Reveal: React.FC<{
  text: string;
  at: number;
  out?: number;
  size?: number;
  weight?: number;
  accent?: string[];
  color?: string;
  style?: React.CSSProperties;
}> = ({ text, at, out, size = 60, weight = 600, accent = [], color = BRAND.ink, style }) => {
  const frame = useCurrentFrame();
  const exit = out === undefined ? 0 : sp(frame, out, 16);
  if (frame < at - 1 || (out !== undefined && frame > out + 24)) return null;

  // Use "|" for explicit balanced line breaks so no orphan word sits alone on a line.
  let n = 0;
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        fontFamily: BRAND.display,
        fontSize: size,
        fontWeight: weight,
        letterSpacing: "-0.025em",
        lineHeight: 1.14,
        color,
        ...style,
      }}
    >
      {text.split("|").map((line, li) => (
        <div
          key={li}
          style={{
            display: "flex",
            justifyContent: "center",
            gap: `0 ${size * 0.24}px`,
            whiteSpace: "nowrap",
          }}
        >
          {line
            .trim()
            .split(" ")
            .map((w, i) => {
              const p = sp(frame, at + n++ * 3, 22);
              const y = (1 - p) * 108 - exit * 108;
              return (
                <span
                  key={i}
                  style={{
                    display: "inline-block",
                    overflow: "hidden",
                    paddingBottom: size * 0.14,
                    marginBottom: -size * 0.14,
                  }}
                >
                  <span
                    style={{
                      display: "inline-block",
                      transform: `translateY(${y}%)`,
                      color: accent.includes(w) ? BRAND.accent : undefined,
                    }}
                  >
                    {w}
                  </span>
                </span>
              );
            })}
        </div>
      ))}
    </div>
  );
};

/** Top-of-frame headline callout band. */
export const Callout: React.FC<{
  text: string;
  at: number;
  out: number;
  accent?: string[];
  size?: number;
  top?: number;
}> = ({ text, at, out, accent, size = 56, top = 54 }) => (
  <div style={{ position: "absolute", top, left: 60, right: 60, pointerEvents: "none" }}>
    <Reveal text={text} at={at} out={out} size={size} accent={accent} />
  </div>
);

/* ---------- Sound ---------- */
/**
 * Frames (at 60 fps) from file start to the loudest sample transient.
 * Measure your own SFX files with `python scripts/sfx-peak.py public/audio/sfx_*.mp3`.
 */
export const PEAK60: Record<string, number> = {
  "sfx_whoosh.mp3": 21,
  "sfx_click.mp3": 5,
  "sfx_pop.mp3": 3,
  "sfx_success.mp3": 3,
};

/** Places an SFX clip so its transient peak lands directly on `hit` frame. */
export const Sfx: React.FC<{ hit: number; src: string; v?: number }> = ({ hit, src, v = 0.8 }) => {
  const offset = PEAK60[src] ?? 0;
  return (
    <Sequence from={Math.max(0, hit - offset)} durationInFrames={180} layout="none" name={src}>
      <Audio src={staticFile(`audio/${src}`)} volume={v} />
    </Sequence>
  );
};

/** Places background music so `songSec` lands on composition frame `at`, with clean fade in/out. */
export const Music: React.FC<{
  songSec: number;
  at: number;
  total: number;
  src?: string;
  v?: number;
}> = ({ songSec, at, total, src = "audio/music.mp3", v = 0.5 }) => {
  const startSong = songSec - at / FPS;
  const delay = startSong < 0 ? Math.round(-startSong * FPS) : 0;
  return (
    <Sequence from={delay} layout="none" name="music">
      <Audio
        src={staticFile(src)}
        trimBefore={startSong > 0 ? Math.round(startSong * FPS) : 0}
        volume={(fr) =>
          interpolate(fr + delay, [delay, delay + 18, total - 60, total], [0, v, v, 0], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          })
        }
      />
    </Sequence>
  );
};

/* ---------- Footage ---------- */
export type Shot = { clip: string; from: number; dur: number; at: number };

export const Footage: React.FC<{ shots: Shot[] }> = ({ shots }) => (
  <AbsoluteFill>
    {shots.map((s, i) => (
      <Sequence key={i} from={s.at} durationInFrames={s.dur} name={s.clip} layout="none">
        <AbsoluteFill>
          <Video
            src={staticFile(`clips/${s.clip}.mp4`)}
            trimBefore={s.from}
            muted
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        </AbsoluteFill>
      </Sequence>
    ))}
  </AbsoluteFill>
);
