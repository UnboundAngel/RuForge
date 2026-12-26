import type { Box, InkPoint, Mark } from "../doc/markTypes";
import type { MarkGrid } from "../hit/gridIndex";
import { marksInBox } from "../hit/hitTest";
import { boxOf } from "../tools/geom";

type Closed = Extract<Mark, { kind: "rect" | "ellipse" }>;
type PenMark = Extract<Mark, { kind: "pen" }>;

/** Share of the scribble's points inside the shape, its edge counted in. */
const INSIDE = 0.9;
/** The scribble spans this share of the shape's width and of its height. */
const COVER = 0.5;
/** A pass turns back only after crossing this share of the scribble's extent on that axis. */
const PASS_SPAN = 0.5;
const MIN_TURNS = 4;
/**
 * Turns per pass length of ground covered across the passes. A fill lays passes a fifth of their length
 * apart or closer; cursive writing runs about 3, so a word written inside a box stays ink.
 */
const MIN_DENSITY = 5;

/** Times the stroke turns back along `axis` after a pass of at least `span`. */
function turns(pts: readonly InkPoint[], axis: 0 | 1, span: number) {
  let n = 0, dir = 0, peak = pts[0][axis];
  for (const p of pts) {
    const v = p[axis];
    if (dir === 0) {
      if (Math.abs(v - peak) >= span) [dir, peak] = [Math.sign(v - peak), v];
    } else if ((v - peak) * dir > 0) peak = v;
    else if ((peak - v) * dir >= span) [n, dir, peak] = [n + 1, -dir, v];
  }
  return n;
}

/** Back-and-forth passes packed densely along either axis of the stroke's box. */
function isScribble(pts: readonly InkPoint[], b: Box) {
  const ext = [b.w, b.h];
  return ([0, 1] as const).some((a) => {
    const n = turns(pts, a, PASS_SPAN * ext[a]);
    return n >= MIN_TURNS && (n * ext[a]) / (ext[1 - a] || 1) >= MIN_DENSITY;
  });
}

/** Distance from the centre in units of the shape's half size along it; 1 on the edge. */
function reach(m: Closed, x: number, y: number) {
  if (m.kind === "ellipse") return Math.hypot((x - m.cx) / m.rx, (y - m.cy) / m.ry);
  return Math.max(Math.abs(x - m.x - m.w / 2) / (m.w / 2), Math.abs(y - m.y - m.h / 2) / (m.h / 2));
}

function fills(m: Mark, ink: PenMark, b: Box): m is Closed {
  if ((m.kind !== "rect" && m.kind !== "ellipse") || m.fill || m.color !== ink.color) return false;
  const [w, h] = m.kind === "rect" ? [m.w, m.h] : [2 * m.rx, 2 * m.ry];
  if (b.w < COVER * w || b.h < COVER * h) return false;
  const inside = ink.pts.filter(([x, y]) => reach(m, x, y) <= 1.05).length;
  return inside >= INSIDE * ink.pts.length;
}

/**
 * A dense scribble inside an empty rect or ellipse of the same color fills the topmost such shape: the
 * filled shape takes the scribble's place and the original drops, so one undo brings both back.
 */
export function scribbleFill(grid: MarkGrid, ink: PenMark): { mark: Closed; drop: string } | null {
  if (ink.pts.length < 8) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of ink.pts) [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x), Math.max(y1, y)];
  const b = boxOf(x0, y0, x1, y1);
  if (!isScribble(ink.pts, b)) return null;
  const target = marksInBox(grid, b).reverse().find((m) => fills(m, ink, b));
  return target ? { mark: { ...target, fill: true }, drop: target.id } : null;
}
