import { stepRadius, type Box, type Mark } from "../doc/markTypes";
import { shapeGeom, type Poly } from "../render/shapeGeom";
import { forEachCell, halfInk, markBounds, type MarkGrid } from "./gridIndex";

function segDist2(px: number, py: number, a: readonly number[], b: readonly number[]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / l2)) : 0;
  const ex = a[0] + t * dx - px;
  const ey = a[1] + t * dy - py;
  return ex * ex + ey * ey;
}

const CHUNK = 32;
const chunkCache = new WeakMap<Poly, Float64Array>();
/** x0,y0,x1,y1 per run of CHUNK segments, so a long stroke tests a few boxes instead of every segment. */
function chunkBoxes(poly: Poly): Float64Array {
  let boxes = chunkCache.get(poly);
  if (boxes) return boxes;
  const n = poly.length;
  boxes = new Float64Array(Math.ceil(n / CHUNK) * 4);
  for (let i = 0; i < n; i++) {
    const c = Math.floor(i / CHUNK) * 4;
    const [x, y] = poly[i];
    const [nx, ny] = poly[(i + 1) % n];
    const first = i % CHUNK === 0;
    boxes[c] = Math.min(first ? x : boxes[c], x, nx);
    boxes[c + 1] = Math.min(first ? y : boxes[c + 1], y, ny);
    boxes[c + 2] = Math.max(first ? x : boxes[c + 2], x, nx);
    boxes[c + 3] = Math.max(first ? y : boxes[c + 3], y, ny);
  }
  chunkCache.set(poly, boxes);
  return boxes;
}

function nearPoly(poly: Poly, closed: boolean, x: number, y: number, tol: number): boolean {
  const n = poly.length;
  const t2 = tol * tol;
  if (n === 1) return segDist2(x, y, poly[0], poly[0]) <= t2;
  const boxes = chunkBoxes(poly);
  const end = closed ? n : n - 1;
  for (let c = 0; c * CHUNK < end; c++) {
    const k = c * 4;
    if (x < boxes[k] - tol || y < boxes[k + 1] - tol || x > boxes[k + 2] + tol || y > boxes[k + 3] + tol) continue;
    for (let i = c * CHUNK, last = Math.min(end, i + CHUNK); i < last; i++) {
      if (segDist2(x, y, poly[i], poly[(i + 1) % n]) <= t2) return true;
    }
  }
  return false;
}

const inBox = (b: Box, x: number, y: number, pad: number) =>
  x >= b.x - pad && x <= b.x + b.w + pad && y >= b.y - pad && y <= b.y + b.h + pad;

function insideFill(m: Mark, x: number, y: number): boolean {
  if (m.kind === "rect" && m.fill) return inBox({ x: Math.min(m.x, m.x + m.w), y: Math.min(m.y, m.y + m.h), w: Math.abs(m.w), h: Math.abs(m.h) }, x, y, 0);
  if (m.kind !== "ellipse" || !m.fill) return false;
  const nx = (x - m.cx) / m.rx;
  const ny = (y - m.cy) / m.ry;
  return nx * nx + ny * ny <= 1;
}

/** Spec 5.3: tolerance is max(half the ink, slop); slop is 6 screen px / zoom for hover, the ring radius for the eraser. */
export function hitMark(m: Mark, x: number, y: number, slop: number, u: number): boolean {
  if (m.kind === "text" || m.kind === "redact") return inBox(markBounds(m, u), x, y, slop);
  if (m.kind === "step") return Math.hypot(x - m.x, y - m.y) <= stepRadius(m.width, u) + slop;
  const tol = Math.max(halfInk(m, u), slop);
  if (m.kind === "pen" || m.kind === "highlight") return nearPoly(m.pts, false, x, y, tol);
  if (insideFill(m, x, y)) return true;
  const g = shapeGeom(m, u);
  return nearPoly(g.poly, g.closed, x, y, tol) || (!!g.head && nearPoly(g.head, false, x, y, tol));
}

function visitHits(grid: MarkGrid, x: number, y: number, slop: number, fn: (i: number) => void) {
  forEachCell(grid, { x: x - slop, y: y - slop, w: 2 * slop, h: 2 * slop }, (ids) => {
    for (const i of ids) {
      if (inBox(grid.boxes[i], x, y, slop) && hitMark(grid.marks[i], x, y, slop, grid.u)) fn(i);
    }
  });
}

/** Topmost mark under the point, or null. */
export function hitTop(grid: MarkGrid, x: number, y: number, slop: number): Mark | null {
  let top = -1;
  visitHits(grid, x, y, slop, (i) => {
    top = Math.max(top, i);
  });
  return grid.marks[top] ?? null;
}

/** Eraser: adds every mark the ring touches to `out` (a Set, so a drag across many frames dedupes for free). */
export function hitAll(grid: MarkGrid, x: number, y: number, slop: number, out: Set<string>) {
  visitHits(grid, x, y, slop, (i) => out.add(grid.marks[i].id));
}

/** Marquee: marks whose bounds intersect the box, in z order. */
export function marksInBox(grid: MarkGrid, b: Box): Mark[] {
  const hit = new Set<number>();
  forEachCell(grid, b, (ids) => {
    for (const i of ids) {
      const o = grid.boxes[i];
      if (o.x <= b.x + b.w && o.x + o.w >= b.x && o.y <= b.y + b.h && o.y + o.h >= b.y) hit.add(i);
    }
  });
  return [...hit].sort((p, q) => p - q).map((i) => grid.marks[i]);
}
