import type { InkPoint } from "../doc/markTypes";
import { count, pack, resample } from "../recognize/resample";
import type { Pts, Stroke } from "../recognize/types";
import { shapeGeom } from "../render/shapeGeom";
import type { SnapMark } from "./shapeMark";

const N = 64;

function outline(m: SnapMark, u: number) {
  const g = m.kind === "highlight" ? { poly: m.pts, closed: false, head: null } : shapeGeom(m, u);
  const poly = g.head ? [...g.poly, ...g.head] : g.poly;
  const pts = Float64Array.from(poly.flatMap(([x, y]) => [x, y]));
  return { pts: resample(pts, N, count(pts) - 1, g.closed), closed: g.closed };
}

function area(p: Pts) {
  let s = 0;
  for (let i = 0, n = count(p); i < n; i++) {
    const j = (i + 1) % n;
    s += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1];
  }
  return s;
}

const distTo = (p: Pts, i: number, x: number, y: number) => Math.hypot(p[i * 2] - x, p[i * 2 + 1] - y);

/** A closed outline starts nearest the stroke start and winds the same way; an open one runs from the end nearest it. */
function align(dst: Pts, src: Pts, closed: boolean): Pts {
  const n = count(dst);
  let start = 0;
  let dir = 1;
  if (closed) {
    for (let i = 1; i < n; i++) if (distTo(dst, i, src[0], src[1]) < distTo(dst, start, src[0], src[1])) start = i;
    if (Math.sign(area(dst)) !== Math.sign(area(src))) dir = -1;
  } else if (distTo(dst, n - 1, src[0], src[1]) < distTo(dst, 0, src[0], src[1])) {
    start = n - 1;
    dir = -1;
  }
  const out = new Float64Array(n * 2);
  for (let i = 0; i < n; i++) {
    const j = (((start + dir * i) % n) + n) % n;
    out[i * 2] = dst[j * 2];
    out[i * 2 + 1] = dst[j * 2 + 1];
  }
  return out;
}

/** Point-for-point blend from the freehand stroke to the snapped outline, 0 to 1 (spec 4.1 snap commit). */
export function morph(src: Stroke, to: SnapMark, u: number): (t: number) => InkPoint[] {
  const a = resample(pack(src), N);
  const o = outline(to, u);
  const b = align(o.pts, a, o.closed);
  return (t) => Array.from({ length: N }, (_, i): InkPoint => [
    a[i * 2] + (b[i * 2] - a[i * 2]) * t,
    a[i * 2 + 1] + (b[i * 2 + 1] - a[i * 2 + 1]) * t,
    0.5,
  ]);
}
