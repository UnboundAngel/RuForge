import type { Box, P } from "../doc/markTypes";

/** Screen px a press must travel before it counts as a drag. */
export const DRAG_PX = 3;

const STEP = Math.PI / 12;

/** Shift on lines: the end swings to the nearest 15 degree step around `a`, same length. */
export function snapAngle(a: P, b: P): P {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  const th = Math.round(Math.atan2(b.y - a.y, b.x - a.x) / STEP) * STEP;
  return { x: a.x + len * Math.cos(th), y: a.y + len * Math.sin(th) };
}

/** Normalized box through two corners. */
export const boxOf = (x0: number, y0: number, x1: number, y1: number): Box => ({
  x: Math.min(x0, x1),
  y: Math.min(y0, y1),
  w: Math.abs(x1 - x0),
  h: Math.abs(y1 - y0),
});

/** Union of boxes, or null for none. */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of boxes) {
    x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.w); y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
