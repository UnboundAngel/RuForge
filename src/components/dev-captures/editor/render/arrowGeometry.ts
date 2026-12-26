import type { P } from "../doc/markTypes";

const STRAIGHT_BELOW = 0.5;
const HEAD_HALF_ANGLE = (28 * Math.PI) / 180;

/** sweep is signed radians from `start` (canvas angle convention). */
export type Arc = { cx: number; cy: number; r: number; start: number; sweep: number };
export type ArrowGeom = { arc: Arc | null; len: number; left: P; right: P };

/** Unit normal of a->b; bend moves the arc midpoint along it. */
function normal(a: P, b: P): P {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
}

/** Where the bend handle sits. */
export function bendPoint(a: P, b: P, bend: number): P {
  const n = normal(a, b);
  return { x: (a.x + b.x) / 2 + n.x * bend, y: (a.y + b.y) / 2 + n.y * bend };
}

/** Inverse of bendPoint for a handle drag: signed distance of p from the chord midpoint along the normal. */
export function bendFromPoint(a: P, b: P, p: P): number {
  const n = normal(a, b);
  return (p.x - (a.x + b.x) / 2) * n.x + (p.y - (a.y + b.y) / 2) * n.y;
}

/** Circle through a, bendPoint, b; null when the bend is too small to read as a curve. */
export function arrowArc(a: P, b: P, bend: number): Arc | null {
  const chord = Math.hypot(b.x - a.x, b.y - a.y);
  if (Math.abs(bend) < STRAIGHT_BELOW || chord === 0) return null;
  const s = Math.abs(bend);
  const r = (chord * chord) / 4 / (2 * s) + s / 2;
  const n = normal(a, b);
  const m = bendPoint(a, b, bend);
  const k = Math.sign(bend) * r;
  const cx = m.x - n.x * k;
  const cy = m.y - n.y * k;
  const start = Math.atan2(a.y - cy, a.x - cx);
  const cos = ((a.x - cx) * (m.x - cx) + (a.y - cy) * (m.y - cy)) / (r * r);
  const turn = Math.sign((a.x - cx) * (m.y - cy) - (a.y - cy) * (m.x - cx)) || 1;
  return { cx, cy, r, start, sweep: turn * 2 * Math.acos(Math.max(-1, Math.min(1, cos))) };
}

export const arcPoint = (arc: Arc, t: number): P => {
  const th = arc.start + arc.sweep * t;
  return { x: arc.cx + arc.r * Math.cos(th), y: arc.cy + arc.r * Math.sin(th) };
};

/** Spec 5.3 head: length clamp(3w, 10u, 0.35 shaft), 28 degree half-angle, aimed along the arc tangent at b. */
export function arrowGeometry(a: P, b: P, bend: number, w: number, u: number): ArrowGeom {
  const arc = arrowArc(a, b, bend);
  const len = arc ? Math.abs(arc.sweep) * arc.r : Math.hypot(b.x - a.x, b.y - a.y);
  const dir = arc
    ? arc.start + arc.sweep + (Math.sign(arc.sweep) * Math.PI) / 2
    : Math.atan2(b.y - a.y, b.x - a.x);
  const lh = Math.min(0.35 * len, Math.max(10 * u, 3 * w));
  const wing = (side: number): P => ({
    x: b.x - lh * Math.cos(dir + side * HEAD_HALF_ANGLE),
    y: b.y - lh * Math.sin(dir + side * HEAD_HALF_ANGLE),
  });
  return { arc, len, left: wing(1), right: wing(-1) };
}
