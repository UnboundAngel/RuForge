import { stepRadius, strokeWidth, type Box, type Mark } from "../doc/markTypes";
import { redactBox } from "../render/redactFill";
import { shapeGeom, type Poly } from "../render/shapeGeom";
import { textLayout } from "../render/textLayout";

const CELL = 64;

/** Uniform 64 px grid of mark indices (z order), rebuilt on commit so a pointer move only tests its own cells. */
export type MarkGrid = { marks: readonly Mark[]; boxes: readonly Box[]; cells: Map<number, number[]>; u: number };

export const halfInk = (m: Mark, u: number) => strokeWidth(m.width, u) * (m.kind === "highlight" ? 2 : 0.5);

function polyBox(polys: readonly Poly[], pad: number): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const poly of polys) {
    for (const [x, y] of poly) {
      x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y);
    }
  }
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + 2 * pad, h: y1 - y0 + 2 * pad };
}

const boxCache = new WeakMap<Mark, Box>();
/** Ink bounds in image px, stroke width included. */
export function markBounds(m: Mark, u: number): Box {
  let b = boxCache.get(m);
  if (b) return b;
  if (m.kind === "text") b = textLayout(m, u).box;
  else if (m.kind === "redact") b = redactBox(m);
  else if (m.kind === "step") {
    const r = stepRadius(m.width, u);
    b = { x: m.x - r, y: m.y - r, w: 2 * r, h: 2 * r };
  } else if (m.kind === "pen" || m.kind === "highlight") b = polyBox([m.pts], halfInk(m, u));
  else {
    const g = shapeGeom(m, u);
    b = polyBox(g.head ? [g.poly, g.head] : [g.poly], halfInk(m, u));
  }
  boxCache.set(m, b);
  return b;
}

function forEachKey(b: Box, fn: (key: number) => void) {
  for (let iy = Math.floor(b.y / CELL); iy <= Math.floor((b.y + b.h) / CELL); iy++) {
    for (let ix = Math.floor(b.x / CELL); ix <= Math.floor((b.x + b.w) / CELL); ix++) fn((ix & 0xffff) | ((iy & 0xffff) << 16));
  }
}

/** Mark indices per cell under the box; one index can show up in several cells. */
export function forEachCell(grid: MarkGrid, b: Box, fn: (ids: number[]) => void) {
  forEachKey(b, (k) => {
    const ids = grid.cells.get(k);
    if (ids) fn(ids);
  });
}

export function buildGrid(marks: readonly Mark[], u: number): MarkGrid {
  const grid: MarkGrid = { marks, boxes: marks.map((m) => markBounds(m, u)), cells: new Map(), u };
  grid.boxes.forEach((b, i) =>
    forEachKey(b, (k) => {
      const ids = grid.cells.get(k);
      if (ids) ids.push(i);
      else grid.cells.set(k, [i]);
    }),
  );
  return grid;
}
