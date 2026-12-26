import { getStroke } from "perfect-freehand";
import { mulberry32 } from "@/lib/mulberry32";
import type { InkPoint } from "../doc/markTypes";
import type { Poly } from "./shapeGeom";

type Outline = number[][];

export const penOutline = (pts: readonly InkPoint[], w: number, sim: boolean, last: boolean): Outline =>
  getStroke(pts as InkPoint[], { size: w, thinning: 0.5, smoothing: 0.5, streamline: 0.45, simulatePressure: sim, last });

export const highlightOutline = (pts: readonly InkPoint[], w: number, last: boolean): Outline =>
  getStroke(pts as InkPoint[], {
    size: 4 * w,
    thinning: 0,
    smoothing: 0.6,
    streamline: 0.5,
    simulatePressure: false,
    start: { cap: false },
    end: { cap: false },
    last,
  });

const KNOTS = 8;
/** 1D value noise in [-1, 1] over t in [0, 1], cubic-eased between seeded knots. */
function valueNoise(knots: readonly number[], t: number): number {
  const s = Math.min(t, 1) * (KNOTS - 1);
  const i = Math.min(Math.floor(s), KNOTS - 2);
  const f = s - i;
  return knots[i] + (knots[i + 1] - knots[i]) * f * f * (3 - 2 * f);
}

const SPACING = 4;
const MAX_PTS = 400;
const CLOSE_OVERSHOOT = 0.02;

/**
 * Spec 5.4 (tldraw approach): resample the shape every 4 px, nudge each point along its normal by seeded noise,
 * vary pressure, then outline with perfect-freehand. Closed shapes start at a seeded point and overshoot the close.
 */
/** Cumulative length at each vertex (closing edge included when closed) and the larger bbox side. */
function pathLengths(poly: Poly, closed: boolean): { cum: number[]; size: number } {
  const n = poly.length;
  const cum = [0];
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  poly.forEach(([x, y], i) => {
    x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    if (i < n - 1 || (closed && n > 1)) cum.push(cum[i] + Math.hypot(poly[(i + 1) % n][0] - x, poly[(i + 1) % n][1] - y));
  });
  return { cum, size: Math.max(x1 - x0, y1 - y0) };
}

/** Point at share f of segment a->b, pushed sideways along its normal. */
function nudged(a: readonly number[], b: readonly number[], f: number, nudge: number, pressure: number): InkPoint {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  return [a[0] + dx * f - (dy / len) * nudge, a[1] + dy * f + (dx / len) * nudge, pressure];
}

export function handOutline(poly: Poly, seed: number, w: number, u: number, { closed = false, taper = 0 } = {}): Outline {
  const { cum, size } = pathLengths(poly, closed);
  const total = cum[cum.length - 1];
  const rand = mulberry32(seed);
  const off = Array.from({ length: KNOTS }, () => rand() * 2 - 1);
  const prs = Array.from({ length: KNOTS }, () => rand() * 2 - 1);
  const start = closed ? rand() * total : 0;
  const span = closed ? total * (1 + CLOSE_OVERSHOOT) : total;
  const jitter = Math.min(1.5 * u, 0.006 * size);
  const count = total ? Math.min(MAX_PTS, Math.max(2, Math.ceil(span / SPACING) + 1)) : 0;
  const pts: InkPoint[] = total ? [] : [[poly[0][0], poly[0][1], 1]];
  for (let k = 0, seg = 0, prev = 0; k < count; k++) {
    const t = k / (count - 1);
    const d = closed ? (start + t * span) % total : t * span;
    if (d < prev) seg = 0;
    prev = d;
    while (seg < cum.length - 2 && d > cum[seg + 1]) seg++;
    const f = (d - cum[seg]) / (cum[seg + 1] - cum[seg] || 1);
    pts.push(nudged(poly[seg], poly[(seg + 1) % poly.length], f, jitter * valueNoise(off, t), 0.85 + 0.15 * valueNoise(prs, t)));
  }
  return getStroke(pts, {
    size: w,
    thinning: 0.25,
    smoothing: 0.6,
    streamline: 0.3,
    simulatePressure: false,
    start: { taper: taper * total },
    last: true,
  });
}

/** Midpoint quadratic smoothing of a perfect-freehand outline into any path (Path2D or a context, no allocation). */
export function traceOutline(path: CanvasPath, o: Outline) {
  const n = o.length;
  if (n < 2) return;
  path.moveTo((o[0][0] + o[1][0]) / 2, (o[0][1] + o[1][1]) / 2);
  for (let i = 1; i <= n; i++) {
    const p = o[i % n];
    const q = o[(i + 1) % n];
    path.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  path.closePath();
}

/** Plain (hand-drawn off) geometry for a round-joined stroke. */
export function tracePoly(path: CanvasPath, poly: Poly, closed: boolean) {
  poly.forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y)));
  if (closed) path.closePath();
}
