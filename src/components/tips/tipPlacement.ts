import type { Box } from "./inkPaths";

/** Screen size plus the strips the note must stay out of: the title bar up top, the bottom toasts or player dock. */
export type TipView = { w: number; h: number; top: number; bottom: number };

const EDGE = 16;
/** Room for the trail between note and target when they sit side by side or stacked. */
const GAP = 72;
/** Diagonal spots sit closer: the vertical offset already gives the trail its length. */
const DIAG = 28;
/** The note never sits this close to what it points at, so the loop has room around it. */
const CLEAR = 24;

export const TIP_TITLE_BAR = 48;

/** Parked bottom-right: where every tip sat before the trail, and where one with nothing to point at still waits. */
export function cornerSpot(size: { w: number; h: number }, view: TipView): { x: number; y: number } {
  return { x: view.w - EDGE - size.w, y: view.h - view.bottom - size.h };
}

function fits(b: Box, target: Box, view: TipView): boolean {
  if (b.x < EDGE || b.y < view.top || b.x + b.w > view.w - EDGE || b.y + b.h > view.h - view.bottom) return false;
  const apart =
    b.x + b.w <= target.x - CLEAR ||
    b.x >= target.x + target.w + CLEAR ||
    b.y + b.h <= target.y - CLEAR ||
    b.y >= target.y + target.h + CLEAR;
  return apart;
}

/** How much of the page a spot would cover (text, controls, art); 0 is empty space. */
export type Busyness = (b: Box) => number;

/** A farther spot only wins when it covers less, so the trail stays short where the page allows. */
const FAR = 140;
const FAR_COST = 1;

/**
 * Where the note goes so the trail can point at `target` from free space: beside it on the roomier side first, then
 * diagonally below or above, then the other side, then straight below or above, each near and a little farther out.
 * Of the spots on screen it takes the one covering the least, earlier ones on a tie. Null when nothing fits; the
 * caller parks it in the corner and the trail still reaches across.
 */
export function placeNote(
  target: Box,
  size: { w: number; h: number },
  view: TipView,
  busy: Busyness = () => 0,
): { x: number; y: number } | null {
  const { w, h } = size;
  const roomRight = view.w - (target.x + target.w);
  const sides: ("left" | "right")[] = roomRight >= target.x ? ["right", "left"] : ["left", "right"];
  const midY = target.y + target.h / 2 - h / 2;
  const beside = (side: "left" | "right") => (side === "left" ? target.x - GAP - w : target.x + target.w + GAP);
  const diagX = (side: "left" | "right") => (side === "left" ? target.x - w - DIAG : target.x + target.w + DIAG);
  const below = target.y + target.h + DIAG;
  const above = target.y - h - DIAG;
  const midX = target.x + target.w / 2 - w / 2;

  const spots: [number, number, number][] = [];
  for (const far of [0, FAR]) {
    const out = (side: "left" | "right") => (side === "left" ? -far : far);
    for (const side of sides) {
      spots.push([beside(side) + out(side), midY, far], [diagX(side), below + far, far], [diagX(side), above - far, far]);
    }
    spots.push([midX, target.y + target.h + GAP + far, far], [midX, target.y - GAP - h - far, far]);
  }

  let best: { x: number; y: number } | null = null;
  let bestCost = Infinity;
  for (const [x, y, far] of spots) {
    const b = { x, y, w, h };
    if (!fits(b, target, view)) continue;
    const cost = busy(b) + (far ? FAR_COST : 0);
    if (cost < bestCost) {
      best = { x, y };
      bestCost = cost;
      if (cost === 0) break;
    }
  }
  return best;
}
