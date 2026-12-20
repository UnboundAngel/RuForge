import { REDUCED_FADE } from "./reduced";
import { DUR, IOS_EASE, POP_TRANSITION, PUSH_TRANSITION } from "./tokens";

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

type Zoom = { scale: number; origin: string };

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

const ZOOM_OPEN = { duration: DUR.zoomOpenSettle, ease: IOS_EASE, opacity: { duration: DUR.fadeIn } } as const;
const ZOOM_CLOSE = { duration: DUR.zoomClose, ease: IOS_EASE } as const;

/**
 * Enter and exit for a pushed page. A page that grew out of a tile shrinks back into it when
 * closed with a button; one the finger is already carrying off keeps sliding the way it went.
 * One a swipe is opening (`driven`) has no push of its own: the finger brings it in.
 */
export function pushedPageMotion(zoom: Zoom | null, reduce: boolean, swiped: boolean, driven = false) {
  const at = { x: 0, scale: 1, opacity: 1 };
  if (reduce) {
    return { initial: { opacity: 0 }, animate: { ...at, transition: REDUCED_FADE }, exit: { opacity: 0, transition: REDUCED_FADE } };
  }
  const slideOut = { x: "100%", transition: POP_TRANSITION };
  if (driven) return { initial: false as const, animate: { scale: 1, opacity: 1 }, exit: slideOut };
  if (zoom) {
    return {
      initial: { scale: zoom.scale, opacity: 0 },
      animate: { ...at, transition: ZOOM_OPEN },
      exit: swiped ? slideOut : { scale: zoom.scale, opacity: 0, transition: ZOOM_CLOSE },
    };
  }
  return { initial: { x: "100%" }, animate: { ...at, transition: PUSH_TRANSITION }, exit: slideOut };
}
