/** Art the finger was on when a page opened, so that page can grow out of it instead of sliding in. */
type Origin = { x: number; y: number; w: number; h: number; at: number };

// Only a tap that pushes a page right away counts; anything older is a stale tap.
const FRESH_MS = 400;

let pending: Origin | null = null;

export function markPageOrigin(el: Element | null) {
  if (!el) return;
  const r = el.getBoundingClientRect();
  pending = { x: r.left, y: r.top, w: r.width, h: r.height, at: performance.now() };
}

export type Zoom = { scale: number; origin: string };

/**
 * Scale and transform origin that put the full page over the tapped art: the page's center
 * maps onto the tile's center at that scale. StrictMode runs this twice, so it does not clear.
 */
export function zoomFromOrigin(): Zoom | null {
  const o = pending;
  if (!o || performance.now() - o.at > FRESH_MS) return null;
  const w = window.innerWidth;
  const h = window.innerHeight;
  const scale = Math.min(0.9, o.w / w);
  const ox = (o.x + o.w / 2 - (scale * w) / 2) / (1 - scale);
  const oy = (o.y + o.h / 2 - (scale * h) / 2) / (1 - scale);
  return { scale, origin: `${ox}px ${oy}px` };
}
