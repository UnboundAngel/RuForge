import { dist, pathLength } from "./resample";
import type { Pt, Pts } from "./types";

type ShaftFit = { control: Pt; bow: number; err: number; maxErr: number };

const K = 24;

/** Nearest point on the sampled curve: distance and curve parameter. */
function nearest(curve: Float64Array, x: number, y: number): [number, number] {
  let best = Infinity, bestT = 0;
  for (let k = 0; k < K; k++) {
    const ax = curve[k * 2], ay = curve[k * 2 + 1], dx = curve[k * 2 + 2] - ax, dy = curve[k * 2 + 3] - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const d = Math.hypot(ax + dx * u - x, ay + dy * u - y);
    if (d < best) [best, bestT] = [d, (k + u) / K];
  }
  return [best, bestT];
}

function sample(curve: Float64Array, a: Pt, c: Pt, b: Pt) {
  for (let k = 0; k <= K; k++) {
    const t = k / K, s = 1 - t;
    curve[k * 2] = s * s * a.x + 2 * s * t * c.x + t * t * b.x;
    curve[k * 2 + 1] = s * s * a.y + 2 * s * t * c.y + t * t * b.y;
  }
}

/** Least-squares control point for fixed ends, given a parameter per point. */
function solveControl(p: Pts, from: number, ts: Float64Array, a: Pt, b: Pt): Pt {
  let nx = 0, ny = 0, den = 0;
  for (let i = from; i < from + ts.length; i++) {
    const t = ts[i - from], s = 1 - t, w = 2 * s * t;
    nx += w * (p[i * 2] - s * s * a.x - t * t * b.x);
    ny += w * (p[i * 2 + 1] - s * s * a.y - t * t * b.y);
    den += w * w;
  }
  return den > 0 ? { x: nx / den, y: ny / den } : { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

/**
 * Quadratic Bezier through points [from, to] with their ends pinned. Starts from arc-length
 * parameters, refits once on the parameters of the nearest curve points, then measures the mean
 * geometric distance.
 */
export function fitShaft(p: Pts, from: number, to: number): ShaftFit {
  const a = { x: p[from * 2], y: p[from * 2 + 1] }, b = { x: p[to * 2], y: p[to * 2 + 1] };
  const total = pathLength(p, from, to) || 1;
  const ts = new Float64Array(to - from + 1);
  for (let i = from + 1; i <= to; i++) ts[i - from] = ts[i - from - 1] + dist(p, i - 1, i) / total;
  const curve = new Float64Array((K + 1) * 2);
  let control = solveControl(p, from, ts, a, b);
  let err = 0, maxErr = 0;
  for (let pass = 0; pass < 2; pass++) {
    sample(curve, a, control, b);
    err = maxErr = 0;
    for (let i = from; i <= to; i++) {
      const [d, t] = nearest(curve, p[i * 2], p[i * 2 + 1]);
      err += d;
      maxErr = Math.max(maxErr, d);
      ts[i - from] = t;
    }
    if (pass === 0) control = solveControl(p, from, ts, a, b);
  }
  const chord = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const bow = Math.hypot(control.x - (a.x + b.x) / 2, control.y - (a.y + b.y) / 2) / 2 / chord;
  return { control, bow, err: err / ts.length / chord, maxErr: maxErr / chord };
}
