import { TILES } from "../prints/castCovers";
import type { Look } from "../prints/ink";

/** Posters are drawn on a 1280 x 800 sheet and scaled to the window. */
export const W = 1280;
export const H = 800;

/** The part of the sheet the window shows. Reaches past its edges when the shapes differ. */
export type View = { left: number; top: number; right: number; bottom: number };

/** Where a cover sits: top left corner, size, turn, and which print of it shows. */
export type Spot = {
  x: number;
  y: number;
  s: number;
  r?: number;
  o?: number;
  z?: number;
  look?: Look;
  delay?: number;
};

/** Which cover takes the nth seat. Strides through the sheet so one artist's covers do not clump. */
export const seatOf = (n: number) => (n * 29 + 7) % TILES;

/** Hands out seats, to the given covers or to all of them in turn. */
export function seat(spots: Spot[], tiles?: number[]): Map<number, Spot> {
  return new Map(spots.slice(0, tiles?.length ?? TILES).map((spot, n) => [tiles ? tiles[n] : seatOf(n), spot]));
}

/** Repeatable jitter between -d and d. */
export const wobble = (i: number, d: number) => (((i * 53) % 11) / 5 - 1) * d;

/** Spot from a center point, turned `r` degrees in place. */
export function mid(cx: number, cy: number, s: number, r = 0): Spot {
  const a = (r * Math.PI) / 180;
  const c = (Math.cos(a) * s) / 2;
  const n = (Math.sin(a) * s) / 2;
  return { x: cx - c + n, y: cy - n - c, s, r };
}

/** Turns a spot as part of a whole layout around a pivot. */
export function turn(spot: Spot, deg: number, px = W / 2, py = H / 2): Spot {
  const a = (deg * Math.PI) / 180;
  const dx = spot.x - px;
  const dy = spot.y - py;
  return { ...spot, x: px + dx * Math.cos(a) - dy * Math.sin(a), y: py + dx * Math.sin(a) + dy * Math.cos(a), r: deg };
}

const COLS = 10;
const ROWS = 7;

/** Covers edge to edge over the whole window. */
export function wall({ left, top, right, bottom }: View): Spot[] {
  const cell = Math.max((right - left) / COLS, (bottom - top) / (ROWS - 0.75));
  return Array.from({ length: COLS * ROWS }, (_, c) => ({
    x: (left + right) / 2 + ((c % COLS) - COLS / 2) * cell,
    y: (top + bottom) / 2 + (Math.floor(c / COLS) - ROWS / 2) * cell,
    s: cell + 1,
  }));
}

/** Off the sheet, in the direction of the cover's own place on the wall. */
export function away(i: number, view: View): Spot {
  const spots = wall(view);
  const g = spots[(i * 11) % spots.length];
  const dx = g.x + g.s / 2 - W / 2;
  const dy = g.y + g.s / 2 - H / 2;
  const far = (view.right - view.left) * 0.56 / (Math.hypot(dx, dy) || 1);
  return { x: g.x + dx * far, y: g.y + dy * far, s: g.s, o: 0 };
}
