import { newMarkId, type Mark, type P } from "../doc/markTypes";
import type { Shape } from "../recognize/types";
import { bendFromPoint } from "../render/arrowGeometry";
import { boxOf } from "../tools/geom";
import { shapeFields } from "../tools/shapes";

export type InkMark = Extract<Mark, { kind: "pen" | "highlight" }>;
export type SnapMark = Extract<Mark, { kind: "line" | "arrow" | "rect" | "ellipse" | "highlight" }>;
/** What follows the pointer after a snap: line end, arrow tip, or the box corner opposite the stroke start. */
export type Grip = { fixed: P; moving: P };

const NO_MODS = { shift: false, alt: false };

/** The arc through a, the quadratic's midpoint and b stands in for the recognizer's quadratic. */
const bendOf = (a: P, c: P, b: P) => bendFromPoint(a, b, { x: (a.x + 2 * c.x + b.x) / 4, y: (a.y + 2 * c.y + b.y) / 4 });

/** Recognized shape as a mark in the stroke's style; the highlighter only snaps to a straight line. */
export function shapeToMark(s: Shape, ink: InkMark): SnapMark | null {
  const base = { id: newMarkId(), seed: ink.seed, color: ink.color, width: ink.width, hand: ink.hand };
  if (ink.kind === "highlight") {
    return s.kind === "line" ? { ...base, kind: "highlight", pts: [[s.from.x, s.from.y, 0.5], [s.to.x, s.to.y, 0.5]] } : null;
  }
  if (s.kind === "line") return { ...base, kind: "line", a: s.from, b: s.to };
  if (s.kind === "arrow") return { ...base, kind: "arrow", a: s.from, b: s.to, bend: s.bend ? bendOf(s.from, s.bend, s.to) : 0 };
  if (s.kind === "rect") return { ...base, kind: "rect", x: s.x, y: s.y, w: s.w, h: s.h, fill: false };
  const [rx, ry] = s.kind === "circle" ? [s.r, s.r] : [s.rx, s.ry];
  return { ...base, kind: "ellipse", cx: s.cx, cy: s.cy, rx, ry, fill: false };
}

export function gripOf(m: SnapMark, start: P): Grip {
  if (m.kind === "line" || m.kind === "arrow") return { fixed: m.a, moving: m.b };
  if (m.kind === "highlight") return { fixed: { x: m.pts[0][0], y: m.pts[0][1] }, moving: { x: m.pts[1][0], y: m.pts[1][1] } };
  const b = m.kind === "rect" ? boxOf(m.x, m.y, m.x + m.w, m.y + m.h) : boxOf(m.cx - m.rx, m.cy - m.ry, m.cx + m.rx, m.cy + m.ry);
  const nearX = start.x - b.x < b.w / 2;
  const nearY = start.y - b.y < b.h / 2;
  return {
    fixed: { x: nearX ? b.x : b.x + b.w, y: nearY ? b.y : b.y + b.h },
    moving: { x: nearX ? b.x + b.w : b.x, y: nearY ? b.y + b.h : b.y },
  };
}

/** The snapped mark with its grip dragged by (dx, dy). */
export function dragGrip(m: SnapMark, g: Grip, dx: number, dy: number): SnapMark {
  const to = { x: g.moving.x + dx, y: g.moving.y + dy };
  if (m.kind === "line" || m.kind === "arrow") return { ...m, b: to };
  if (m.kind === "highlight") return { ...m, pts: [m.pts[0], [to.x, to.y, 0.5]] };
  return { ...m, ...shapeFields(m.kind, g.fixed, to, NO_MODS, m.fill) } as SnapMark;
}
