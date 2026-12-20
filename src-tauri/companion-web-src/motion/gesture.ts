import { useRef, type PointerEvent } from "react";

// The first few px decide the gesture: sideways belongs to us, anything else scrolls.
export const LOCK_PX = 10;
/**
 * iOS and Android both own swipes that start on the screen edge (back, app switch), so a
 * sideways gesture of ours only counts from this far in. Claude starts some of its swipes at
 * the very edge; ours start just inside it instead.
 */
const EDGE_INSET_PX = 24;

function sideScroller(target: EventTarget | null, stop: Element): Element | null {
  for (let el = target instanceof Element ? target : null; el && el !== stop; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return el;
  }
  return null;
}

/** A shelf at its start has nothing to show to the left, so a rightward drag there can mean the drawer. */
export function sideScrollerAtStart(target: EventTarget | null, stop: Element): boolean {
  const el = sideScroller(target, stop);
  // A snap back on a high-density screen can rest a fraction of a px past 0.
  return el !== null && el.scrollLeft < 1;
}

/** A row that scrolls sideways keeps its own swipe; for the drawer, only once it has scrolled. */
function keepsSwipe(target: EventTarget, stop: Element, reach: Reach): boolean {
  return sideScroller(target, stop) !== null && !(reach === "drawer" && sideScrollerAtStart(target, stop));
}

/**
 * A home screen app on iOS has no system back swipe, so nothing owns its left edge; the back
 * swipe takes it there, as Claude's does. Safari tabs and Android keep their edge back.
 */
const LEFT_EDGE_FREE = (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** `back` and `drawer` claim the left edge where the OS leaves it free; `drawer` also takes shelves at their start. */
export type Reach = "inset" | "back" | "drawer";

function onScreenEdge(clientX: number, reach: Reach): boolean {
  if (clientX > window.innerWidth - EDGE_INSET_PX) return true;
  return clientX < EDGE_INSET_PX && !(reach !== "inset" && LEFT_EDGE_FREE);
}

export type Start = { x: number; y: number; t: number; id: number };

/**
 * Pointer handlers that wait for the first few px, then hand a sideways move to `onLock` with
 * its dx and where and when the finger went down, so the move that crossed the lock still counts
 * toward distance and speed. Vertical moves, edge starts and side scrollers are left to the browser, as far as
 * `reach` allows.
 */
export function useHorizontalLock(onLock: (e: PointerEvent<HTMLElement>, dx: number, from: Start) => void, enabled = true, reach: Reach = "inset") {
  const start = useRef<Start | null>(null);
  const forget = () => {
    start.current = null;
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      const ok = enabled && e.isPrimary && !onScreenEdge(e.clientX, reach) && !keepsSwipe(e.target, e.currentTarget, reach);
      start.current = ok ? { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId } : null;
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const s = start.current;
      if (!s || s.id !== e.pointerId) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
      start.current = null;
      if (Math.abs(dx) > Math.abs(dy)) onLock(e, dx, s);
    },
    onPointerUp: forget,
    onPointerCancel: forget,
  };
}

/** Finger speed in px/s over the last ~80 ms, for gestures that track the pointer by hand. */
export function velocityTracker() {
  let samples: Array<{ x: number; t: number }> = [];
  return {
    push(x: number, t = performance.now()) {
      samples.push({ x, t });
      samples = samples.filter((s) => t - s.t < 80);
    },
    read(): number {
      const a = samples[0];
      const b = samples[samples.length - 1];
      if (!a || !b || b.t === a.t) return 0;
      return ((b.x - a.x) / (b.t - a.t)) * 1000;
    },
  };
}
