import React from "react";
import { AbsoluteFill, useCurrentFrame } from "remotion";
import { Cursor, CursorEvent } from "./Cursor";
import { Stage, Zoom } from "./Stage";
import { BRAND, Callout, Reveal, Show, sp, tw } from "./kit";

const WIN_W = 1360;
const WIN_H = 760;
const WIN_LEFT = (1920 - WIN_W) / 2; // 280
const WIN_TOP = 196;

// Single source of truth for cursor movement, click, and camera zoom focus.
const CLICK_FRAME = 150;
const BTN_X = WIN_LEFT + WIN_W - 148;
const BTN_Y = WIN_TOP + 98;

const EVENTS: CursorEvent[] = [
  { f: 75, x: WIN_LEFT + 720, y: WIN_TOP + 470, type: "move" },
  { f: 128, x: BTN_X, y: BTN_Y, type: "move" },
  { f: CLICK_FRAME, x: BTN_X, y: BTN_Y, type: "click" },
  { f: 280, x: WIN_LEFT + 620, y: WIN_TOP + 430, type: "move" },
];

// One action-driven whole-window spring zoom: orient -> spring in on click -> hold -> return.
const ZOOMS: Zoom[] = [{ f: CLICK_FRAME, x: BTN_X, y: BTN_Y, s: 1.36, hold: 110 }];

export const Demo: React.FC = () => {
  const frame = useCurrentFrame();

  // Live UI state driven directly by the click frame
  const clicked = frame >= CLICK_FRAME;
  const syncProgress = tw(frame, CLICK_FRAME + 8, CLICK_FRAME + 78, 0, 1);
  const done = frame >= CLICK_FRAME + 80;
  const btnPress =
    frame >= CLICK_FRAME - 3 && frame <= CLICK_FRAME + 8
      ? 0.96 + 0.04 * Math.abs(frame - CLICK_FRAME) / 8
      : 1;

  const successRate = (98.4 + 1.5 * syncProgress).toFixed(1);
  const latencyMs = Math.round(118 - 76 * syncProgress);
  const rowIn = sp(frame, CLICK_FRAME + 76, 26);

  // End card fade-in (held > 2.5 s)
  const endCardP = sp(frame, 445, 34);

  return (
    <AbsoluteFill style={{ background: BRAND.bg }}>
      <Stage
        width={WIN_W}
        height={WIN_H}
        left={WIN_LEFT}
        top={WIN_TOP}
        title="Acme Cloud - Pipeline Monitor"
        zooms={ZOOMS}
        enter={0}
        exit={435}
        overlay={
          <Show from={65} until={435}>
            <Cursor events={EVENTS} />
          </Show>
        }
      >
        {/* Placeholder SaaS UI built from plain divs */}
        <div
          style={{
            display: "flex",
            height: "100%",
            fontFamily: BRAND.text,
            color: BRAND.ink,
            background: BRAND.surface,
          }}
        >
          {/* Sidebar */}
          <div
            style={{
              width: 240,
              borderRight: `1px solid ${BRAND.border}`,
              padding: "26px 20px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
              background: "rgba(255,255,255,0.015)",
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.08em", color: BRAND.muted, marginBottom: 8 }}>
              WORKSPACE
            </div>
            {["Overview", "Deployments", "Metrics", "Webhooks"].map((item, i) => (
              <div
                key={item}
                style={{
                  padding: "10px 14px",
                  borderRadius: 10,
                  fontSize: 15,
                  fontWeight: i === 0 ? 600 : 500,
                  background: i === 0 ? "rgba(59,130,246,0.16)" : "transparent",
                  color: i === 0 ? BRAND.ink : BRAND.muted,
                  border: i === 0 ? "1px solid rgba(59,130,246,0.35)" : "1px solid transparent",
                }}
              >
                {item}
              </div>
            ))}
          </div>

          {/* Main workspace */}
          <div style={{ flex: 1, padding: "28px 34px", display: "flex", flexDirection: "column", gap: 24 }}>
            {/* Top header + action button */}
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div>
                <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: "-0.02em" }}>Production Cluster</div>
                <div style={{ fontSize: 14, color: BRAND.muted, marginTop: 4 }}>
                  {done ? "All regions verified in 42 ms" : clicked ? "Running live verification..." : "Ready for deployment check"}
                </div>
              </div>

              <div
                style={{
                  padding: "12px 22px",
                  borderRadius: 10,
                  fontSize: 15,
                  fontWeight: 600,
                  background: done ? BRAND.success : BRAND.accent,
                  color: "#ffffff",
                  boxShadow: done
                    ? "0 8px 24px rgba(34,197,94,0.35)"
                    : "0 8px 24px rgba(59,130,246,0.35)",
                  transform: `scale(${btnPress})`,
                }}
              >
                {done ? "Verified" : clicked ? "Verifying..." : "Run Check"}
              </div>
            </div>

            {/* Live progress strip */}
            <div
              style={{
                height: 6,
                borderRadius: 99,
                background: "rgba(255,255,255,0.08)",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  width: `${Math.round((clicked ? Math.max(0.08, syncProgress) : 0) * 100)}%`,
                  height: "100%",
                  borderRadius: 99,
                  background: done ? BRAND.success : BRAND.accent,
                }}
              />
            </div>

            {/* Metric row */}
            <div style={{ display: "flex", gap: 18 }}>
              <div
                style={{
                  flex: 1,
                  padding: "20px 22px",
                  borderRadius: 14,
                  background: BRAND.surfaceElevated,
                  border: `1px solid ${BRAND.border}`,
                }}
              >
                <div style={{ fontSize: 13, color: BRAND.muted }}>Health Score</div>
                <div style={{ fontSize: 34, fontWeight: 700, marginTop: 6, fontVariantNumeric: "tabular-nums" }}>
                  {successRate}%
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  padding: "20px 22px",
                  borderRadius: 14,
                  background: BRAND.surfaceElevated,
                  border: `1px solid ${BRAND.border}`,
                }}
              >
                <div style={{ fontSize: 13, color: BRAND.muted }}>P95 Latency</div>
                <div style={{ fontSize: 34, fontWeight: 700, marginTop: 6, fontVariantNumeric: "tabular-nums" }}>
                  {latencyMs} ms
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  padding: "20px 22px",
                  borderRadius: 14,
                  background: BRAND.surfaceElevated,
                  border: `1px solid ${BRAND.border}`,
                }}
              >
                <div style={{ fontSize: 13, color: BRAND.muted }}>Status</div>
                <div
                  style={{
                    fontSize: 24,
                    fontWeight: 600,
                    marginTop: 12,
                    color: done ? BRAND.success : clicked ? BRAND.accentHover : BRAND.ink,
                  }}
                >
                  {done ? "Healthy" : clicked ? "Checking" : "Standby"}
                </div>
              </div>
            </div>

            {/* Activity list */}
            <div
              style={{
                flex: 1,
                borderRadius: 14,
                background: BRAND.surfaceElevated,
                border: `1px solid ${BRAND.border}`,
                padding: "18px 22px",
                display: "flex",
                flexDirection: "column",
                gap: 12,
              }}
            >
              <div style={{ fontSize: 14, fontWeight: 600, color: BRAND.muted }}>Recent Checks</div>

              {done && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 16px",
                    borderRadius: 10,
                    background: "rgba(34,197,94,0.12)",
                    border: "1px solid rgba(34,197,94,0.35)",
                    opacity: rowIn,
                    transform: `translateY(${(1 - rowIn) * 14}px)`,
                  }}
                >
                  <span style={{ fontSize: 15, fontWeight: 600 }}>us-east-1 edge verification passed</span>
                  <span style={{ fontSize: 13, color: BRAND.success, fontWeight: 600 }}>42 ms</span>
                </div>
              )}

              {[
                { name: "eu-west-1 worker pool synced", ms: "54 ms" },
                { name: "ap-south-1 database replica healthy", ms: "61 ms" },
              ].map((r) => (
                <div
                  key={r.name}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "12px 16px",
                    borderRadius: 10,
                    background: "rgba(255,255,255,0.03)",
                    border: `1px solid ${BRAND.border}`,
                  }}
                >
                  <span style={{ fontSize: 15, color: BRAND.ink }}>{r.name}</span>
                  <span style={{ fontSize: 13, color: BRAND.muted }}>{r.ms}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Stage>

      {/* Opening headline (0..130) */}
      <Callout text="Ship product demos | that feel native" at={12} out={120} accent={["native"]} size={54} top={52} />

      {/* Action-synced callout landing right on the click frame */}
      <Callout text="One click triggers | live verification" at={CLICK_FRAME} out={305} accent={["live"]} size={54} top={52} />

      {/* Final product beat before CTA */}
      <Callout text="Every frame sharp | at 60 fps" at={325} out={425} accent={["60", "fps"]} size={54} top={52} />

      {/* End card + CTA held for > 2.5 s */}
      <Show from={445}>
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            gap: 28,
            background: `rgba(7, 11, 20, ${0.86 * endCardP})`,
            opacity: endCardP,
          }}
        >
          <Reveal text="Verify every release | in one click" at={452} size={70} accent={["one", "click"]} />
          <div
            style={{
              marginTop: 12,
              padding: "16px 34px",
              borderRadius: 12,
              background: BRAND.accent,
              color: "#ffffff",
              fontFamily: BRAND.display,
              fontSize: 24,
              fontWeight: 600,
              boxShadow: "0 16px 40px rgba(59,130,246,0.38)",
              transform: `translateY(${(1 - sp(frame, 468, 24)) * 18}px)`,
              opacity: sp(frame, 468, 24),
            }}
          >
            Start free trial
          </div>
        </AbsoluteFill>
      </Show>
    </AbsoluteFill>
  );
};
