import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { BRAND, Key, channel, sp } from "./kit";

export type Zoom = {
  /** Frame when the click / real action happens. */
  f: number;
  /** Target X in composition px (relative to the 1920x1080 canvas). */
  x: number;
  /** Target Y in composition px (relative to the 1920x1080 canvas). */
  y: number;
  /** Target scale factor. Respect max zoom = source px / on-screen px. */
  s: number;
  /** Frames to hold steady while the result completes before returning to 1.0. */
  hold?: number;
};

export type StageProps = {
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  title?: string;
  zooms?: Zoom[];
  /** Lowest y (px) the window's top edge may reach while zoomed; keeps headlines clear. */
  safeTop?: number;
  enter?: number;
  exit?: number;
  /** Optional defocused layer rendered behind the stage for extra depth. */
  backdrop?: React.ReactNode;
  /** Optional overlay rendered inside the camera transform above the window (e.g. <Cursor />). */
  overlay?: React.ReactNode;
  children: React.ReactNode;
};

/**
 * Generalized SaaS app window stage with depth layers and whole-window spring camera.
 * Moves the entire window (chrome, shadow, glass sheen, content) together so labels never clip.
 */
export const Stage: React.FC<StageProps> = ({
  width = 1360,
  height = 780,
  left = (1920 - width) / 2,
  top = 188,
  title = "Workspace",
  zooms = [],
  safeTop = 150,
  enter = 0,
  exit,
  backdrop,
  overlay,
  children,
}) => {
  const f = useCurrentFrame();

  // Build continuous additive channels for zoom scale and pan offsets
  const scaleKeys: Key[] = [];
  const txKeys: Key[] = [];
  const tyKeys: Key[] = [];

  for (const z of zooms) {
    const start = Math.max(0, z.f - 18);
    const hold = z.hold ?? 60;
    const txTarget = (960 - z.x) * (z.s - 1) * 0.72;
    // Keep the zoomed window's top edge below the headline area (safeTop) so callouts never collide with it.
    const cy = top + height / 2;
    const minTy = safeTop - (cy - (height / 2) * z.s);
    const tyTarget = Math.max((540 - z.y) * (z.s - 1) * 0.72, minTy);

    scaleKeys.push({ f: start, v: z.s, dur: 38 });
    scaleKeys.push({ f: z.f + hold, v: 1, dur: 48 });

    txKeys.push({ f: start, v: txTarget, dur: 38 });
    txKeys.push({ f: z.f + hold, v: 0, dur: 48 });

    tyKeys.push({ f: start, v: tyTarget, dur: 38 });
    tyKeys.push({ f: z.f + hold, v: 0, dur: 48 });
  }

  const camScale = channel(f, 1, scaleKeys);
  const camTx = channel(f, 0, txKeys);
  const camTy = channel(f, 0, tyKeys);

  // Subtle entrance settle and optional exit fade
  const inP = sp(f, enter, 52, 28);
  const outP = exit === undefined ? 0 : sp(f, exit, 36);
  const rx = (1 - inP) * 6;
  const ry = (1 - inP) * -7 + outP * 5;
  const tyEnter = (1 - inP) * 90 + outP * 32;
  const scEnter = 0.94 + 0.06 * inP - 0.05 * outP;

  const chromeH = 42;

  return (
    <AbsoluteFill style={{ background: BRAND.bg, overflow: "hidden" }}>
      {/* Depth layer 1: defocused ambient lighting / optional backdrop footage */}
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        {backdrop ? (
          <AbsoluteFill style={{ transform: "scale(1.4)", filter: "blur(64px) saturate(1.2)", opacity: 0.35 }}>
            {backdrop}
          </AbsoluteFill>
        ) : (
          <>
            <div
              style={{
                position: "absolute",
                left: 260,
                top: 110,
                width: 900,
                height: 620,
                borderRadius: 999,
                background: "radial-gradient(circle, rgba(59,130,246,0.22) 0%, rgba(59,130,246,0) 70%)",
                filter: "blur(48px)",
              }}
            />
            <div
              style={{
                position: "absolute",
                right: 220,
                bottom: 80,
                width: 780,
                height: 540,
                borderRadius: 999,
                background: "radial-gradient(circle, rgba(99,102,241,0.16) 0%, rgba(99,102,241,0) 70%)",
                filter: "blur(56px)",
              }}
            />
          </>
        )}
        {/* Depth layer 2: radial edge vignette */}
        <AbsoluteFill
          style={{
            background:
              "radial-gradient(ellipse 72% 62% at 50% 54%, rgba(7,11,20,0) 0%, rgba(7,11,20,0.88) 100%)",
          }}
        />
      </AbsoluteFill>

      {/* Depth layer 3: 3D perspective stage + whole-window camera */}
      <AbsoluteFill style={{ perspective: 2400, opacity: 1 - outP * 0.65 }}>
        <AbsoluteFill
          style={{
            transformOrigin: "960px 540px",
            transform: `translate(${camTx}px, ${camTy + tyEnter}px) scale(${camScale * scEnter}) rotateX(${rx}deg) rotateY(${ry}deg)`,
          }}
        >
          {/* Window frame + contact shadows */}
          <div
            style={{
              position: "absolute",
              left,
              top,
              width,
              height,
              borderRadius: 18,
              background: BRAND.surface,
              border: `1px solid ${BRAND.border}`,
              boxShadow:
                "0 60px 120px rgba(0,0,0,0.62), 0 18px 40px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.08)",
              overflow: "hidden",
              display: "flex",
              flexDirection: "column",
            }}
          >
            {/* Minimalist window chrome */}
            <div
              style={{
                height: chromeH,
                padding: "0 18px",
                background: BRAND.surfaceElevated,
                borderBottom: `1px solid ${BRAND.border}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexShrink: 0,
              }}
            >
              <div style={{ display: "flex", gap: 8 }}>
                <span style={{ width: 11, height: 11, borderRadius: 99, background: "rgba(255,255,255,0.18)" }} />
                <span style={{ width: 11, height: 11, borderRadius: 99, background: "rgba(255,255,255,0.18)" }} />
                <span style={{ width: 11, height: 11, borderRadius: 99, background: "rgba(255,255,255,0.18)" }} />
              </div>
              <div
                style={{
                  fontFamily: BRAND.text,
                  fontSize: 13,
                  fontWeight: 500,
                  color: BRAND.muted,
                  letterSpacing: "0.01em",
                }}
              >
                {title}
              </div>
              <div style={{ width: 49 }} />
            </div>

            {/* App content slot */}
            <div style={{ position: "relative", flex: 1, overflow: "hidden" }}>{children}</div>

            {/* Subtle glass sheen */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
                background: "linear-gradient(125deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 36%)",
              }}
            />
          </div>

          {/* Cursor / touch marks live in the same camera space */}
          {overlay}
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
