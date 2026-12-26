import { hookHead, strokeHead } from "./arrowHead";
import { closedShape, closeLoop } from "./closedShape";
import { bboxDiagonal, count, dist, maxDevFromChord, pack, pathLength, resample } from "./resample";
import { fitShaft } from "./shaft";
import {
  CURVE_MAX_BEND, HEAD_MIN_SCALE, HV_SNAP_DEG, MIN_LEN_SCREEN, RESAMPLE_N, SHAFT_FIT_ERR, SHAFT_MAX_ERR, SHAFT_STRAIGHT_BOW,
  STRAIGHT_CHORD, STRAIGHT_DEV,
} from "./thresholds";
import type { Pt, Pts, Shape, Stroke } from "./types";

const at = (p: Pts, i: number): Pt => ({ x: p[i * 2], y: p[i * 2 + 1] });

function line(p: Pts, len: number): Shape | null {
  const last = count(p) - 1;
  const dev = maxDevFromChord(p, 0, last) / bboxDiagonal(p);
  if (dist(p, 0, last) / len < STRAIGHT_CHORD || dev > STRAIGHT_DEV) return null;
  const from = at(p, 0), to = at(p, last);
  const deg = Math.abs((Math.atan2(to.y - from.y, to.x - from.x) * 180) / Math.PI);
  if (Math.min(deg, 180 - deg) <= HV_SNAP_DEG) from.y = to.y = (from.y + to.y) / 2;
  else if (Math.abs(deg - 90) <= HV_SNAP_DEG) from.x = to.x = (from.x + to.x) / 2;
  return { kind: "line", from, to, confidence: 1 - dev / STRAIGHT_DEV };
}

/** Arrow along points [0, tip] of p; `reversed` points it at p[0]. */
function arrow(p: Pts, tip: number, headLen: number, reversed = false): Extract<Shape, { kind: "arrow" }> | null {
  const fit = fitShaft(p, 0, tip);
  if (fit.err > SHAFT_FIT_ERR || fit.maxErr > SHAFT_MAX_ERR || fit.bow > CURVE_MAX_BEND) return null;
  const [from, to] = reversed ? [at(p, tip), at(p, 0)] : [at(p, 0), at(p, tip)];
  const bend = fit.bow >= SHAFT_STRAIGHT_BOW ? { bend: fit.control } : {};
  return { kind: "arrow", from, to, ...bend, headLen, confidence: 1 - fit.err / SHAFT_FIT_ERR };
}

function mergeWithShaft(head: Pts, prev: Stroke): Shape | null {
  const shaft = resample(pack(prev), RESAMPLE_N);
  const h = strokeHead(head, shaft);
  const shape = h && arrow(shaft, RESAMPLE_N - 1, h.headLen, h.tipAtStart);
  return shape && { ...shape, mergesPrev: true };
}

/**
 * Called once per hold, never per pointer move. `stroke` is in image px; `zoom` (screen px per image px)
 * keeps the size gate in screen px. `prev` is the last committed pen stroke when the UI's two-stroke
 * window is still open and it has not been merged; a head drawn after it merges into one arrow.
 */
export function recognize(stroke: Stroke, zoom = 1, prev?: Stroke): Shape | null {
  if (stroke.length < 2) return null;
  const raw = pack(stroke);
  const screenLen = pathLength(raw) * zoom;
  // A lone head leg is short by nature, so a merge gets a lower size gate.
  if (screenLen < MIN_LEN_SCREEN * (prev ? HEAD_MIN_SCALE : 1)) return null;
  const p = resample(raw, RESAMPLE_N);
  const merged = prev && prev.length > 1 ? mergeWithShaft(p, prev) : null;
  if (merged || screenLen < MIN_LEN_SCREEN) return merged;
  // Ratios use the resampled length: sub-pixel sensor jitter inflates the raw one.
  const len = pathLength(p);
  const straight = line(p, len);
  if (straight) return straight;
  const loop = closeLoop(p, len);
  if (loop) return closedShape(loop);
  const head = hookHead(p, len);
  return head && arrow(p, head.tip, head.headLen);
}
