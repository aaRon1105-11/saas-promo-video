import React from "react";
import { useCurrentFrame } from "remotion";
import { minJerk, tw } from "./kit";

export type CursorEventType = "move" | "click" | "tap" | "dragStart" | "dragEnd";

export type CursorEvent = {
  /** Absolute composition frame of the event. */
  f: number;
  /** Target x coordinate in the stage coordinate space. */
  x: number;
  /** Target y coordinate in the stage coordinate space. */
  y: number;
  type: CursorEventType;
};

export const CursorSvg: React.FC<{ size?: number }> = ({ size = 28 }) => (
  <svg
    width={size}
    height={size * 1.45}
    viewBox="0 0 16 24"
    style={{ display: "block", filter: "drop-shadow(0 3px 6px rgba(0,0,0,0.48))" }}
  >
    <path
      d="M1 1 L1 18.5 L5.4 14.6 L8.3 21.4 L11.2 20.2 L8.4 13.6 L14.2 13.6 Z"
      fill="#ffffff"
      stroke="#0b0f19"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />
  </svg>
);

/**
 * Synthetic vector cursor driven by an events array `{ f, x, y, type }`.
 * Paths between consecutive events follow a minimum-jerk curve with soft starts and settles.
 */
export const Cursor: React.FC<{
  events: CursorEvent[];
  size?: number;
  rippleColor?: string;
}> = ({ events, size = 28, rippleColor = "rgba(96, 165, 250, 0.85)" }) => {
  const frame = useCurrentFrame();
  if (events.length === 0) return null;

  const first = events[0];
  const fadeIn = tw(frame, first.f - 10, first.f, 0, 1);
  if (frame < first.f - 10) return null;

  // Resolve interpolated position along minJerk segments
  let x = first.x;
  let y = first.y;

  if (frame >= first.f) {
    let idx = 0;
    while (idx + 1 < events.length && frame >= events[idx + 1].f) {
      idx++;
    }
    const cur = events[idx];
    const next = events[idx + 1];
    if (!next || next.f <= cur.f) {
      x = cur.x;
      y = cur.y;
    } else {
      const p = minJerk((frame - cur.f) / (next.f - cur.f));
      x = cur.x + (next.x - cur.x) * p;
      y = cur.y + (next.y - cur.y) * p;
    }
  }

  // Click / tap press compression
  let pressScale = 1;
  for (const ev of events) {
    if (ev.type === "click" || ev.type === "tap") {
      if (frame >= ev.f - 5 && frame <= ev.f + 10) {
        const down = tw(frame, ev.f - 5, ev.f, 0, 1);
        const up = tw(frame, ev.f, ev.f + 10, 0, 1);
        pressScale = 1 - 0.16 * Math.min(down, 1 - up);
      }
    }
  }

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {/* Expanding ripple rings on click / tap frames */}
      {events.map((ev, i) => {
        if (ev.type !== "click" && ev.type !== "tap") return null;
        if (frame < ev.f || frame > ev.f + 24) return null;
        const t = tw(frame, ev.f, ev.f + 24, 0, 1);
        return (
          <div
            key={i}
            style={{
              position: "absolute",
              left: ev.x - 26,
              top: ev.y - 26,
              width: 52,
              height: 52,
              borderRadius: 999,
              border: `2.5px solid ${rippleColor}`,
              opacity: (1 - t) * 0.9,
              transform: `scale(${0.45 + t * 1.45})`,
            }}
          />
        );
      })}

      {/* Pointer tip anchored at (x, y) */}
      <div
        style={{
          position: "absolute",
          left: x,
          top: y,
          opacity: fadeIn,
          transform: `translate(-2px, -2px) scale(${pressScale})`,
          transformOrigin: "2px 2px",
        }}
      >
        <CursorSvg size={size} />
      </div>
    </div>
  );
};
