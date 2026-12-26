import { strokeWidth, type Mark } from "../doc/markTypes";
import { arcPoint, arrowGeometry } from "./arrowGeometry";

export type Poly = readonly (readonly number[])[];
export type ShapeMark = Extract<Mark, { kind: "line" | "arrow" | "rect" | "ellipse" }>;
/** One polyline per shape feeds the plain stroke, the hand-drawn outline and hit testing alike. */
export type ShapeGeom = { poly: Poly; closed: boolean; head: Poly | null };

const SEG_PX = 6;
const CORNER_STEPS = 6;
const clampN = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.ceil(n)));

function roundRect(m: Extract<ShapeMark, { kind: "rect" }>, u: number): number[][] {
  const x0 = Math.min(m.x, m.x + m.w);
  const y0 = Math.min(m.y, m.y + m.h);
  const x1 = x0 + Math.abs(m.w);
  const y1 = y0 + Math.abs(m.h);
  const r = Math.min(6 * u, (x1 - x0) / 2, (y1 - y0) / 2);
  const corners = [[x1 - r, y0 + r], [x1 - r, y1 - r], [x0 + r, y1 - r], [x0 + r, y0 + r]];
  const out: number[][] = [];
  corners.forEach(([cx, cy], i) => {
    for (let k = 0; k <= CORNER_STEPS; k++) {
      const th = ((i - 1) * Math.PI) / 2 + (k / CORNER_STEPS) * (Math.PI / 2);
      out.push([cx + r * Math.cos(th), cy + r * Math.sin(th)]);
    }
  });
  return out;
}

function ellipse(m: Extract<ShapeMark, { kind: "ellipse" }>): number[][] {
  const n = clampN((Math.PI * (Math.abs(m.rx) + Math.abs(m.ry))) / SEG_PX, 24, 360);
  return Array.from({ length: n }, (_, i) => {
    const th = (i / n) * 2 * Math.PI;
    return [m.cx + m.rx * Math.cos(th), m.cy + m.ry * Math.sin(th)];
  });
}

function build(m: ShapeMark, u: number): ShapeGeom {
  if (m.kind === "rect") return { poly: roundRect(m, u), closed: true, head: null };
  if (m.kind === "ellipse") return { poly: ellipse(m), closed: true, head: null };
  const ends = [[m.a.x, m.a.y], [m.b.x, m.b.y]];
  if (m.kind === "line") return { poly: ends, closed: false, head: null };
  const g = arrowGeometry(m.a, m.b, m.bend, strokeWidth(m.width, u), u);
  const { arc } = g;
  const n = arc ? clampN(g.len / SEG_PX, 8, 360) : 0;
  const poly = arc
    ? Array.from({ length: n + 1 }, (_, i) => {
      const p = arcPoint(arc, i / n);
      return [p.x, p.y];
    })
    : ends;
  return { poly, closed: false, head: [[g.left.x, g.left.y], [m.b.x, m.b.y], [g.right.x, g.right.y]] };
}

const cache = new WeakMap<ShapeMark, ShapeGeom>();
/** Cached per immutable mark; u is fixed per image, so it is not part of the key. */
export function shapeGeom(m: ShapeMark, u: number): ShapeGeom {
  let g = cache.get(m);
  if (!g) {
    g = build(m, u);
    cache.set(m, g);
  }
  return g;
}
