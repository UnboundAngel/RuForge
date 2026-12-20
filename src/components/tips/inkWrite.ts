import { OVERLAY_EASE } from "@/lib/overlayMotion";

const EASE = `cubic-bezier(${OVERLAY_EASE.join(", ")})`;

/** Ink timing, ms: the note lands first, then the trail, the loop, and last the line under the answer. */
export const INK = {
  trailAt: 200,
  trailMs: 760,
  loopMs: 440,
  underMs: 260,
} as const;
export const INK_DONE_AT = INK.trailAt + INK.trailMs + INK.loopMs - 120;

/**
 * Writes a stroke on from its start. The dash is a hair longer than the path so the round cap leaves no dot behind
 * at rest; once written the dash comes off, so a target that moves later stretches the stroke instead of clipping it.
 */
export function inkIn(path: SVGPathElement | null, delay: number, ms: number, reduce: boolean): Animation | null {
  if (!path) return null;
  // Strokes start hidden in CSS so nothing flashes before this runs; whatever happens they end shown.
  if (reduce || typeof path.animate !== "function" || typeof path.getTotalLength !== "function") {
    path.style.opacity = "1";
    return null;
  }
  const len = path.getTotalLength();
  path.style.strokeDasharray = `${len} ${len + 2}`;
  const a = path.animate(
    [
      { strokeDashoffset: len, opacity: 0 },
      { strokeDashoffset: len * 0.985, opacity: 1, offset: 0.03 },
      { strokeDashoffset: 0, opacity: 1 },
    ],
    { duration: ms, delay, easing: EASE, fill: "both" },
  );
  a.onfinish = () => {
    path.style.strokeDasharray = "";
    path.style.opacity = "1";
    a.cancel();
  };
  return a;
}
