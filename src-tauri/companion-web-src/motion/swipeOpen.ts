import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { animate, motionValue, type MotionValue } from "motion/react";
import { useHorizontalLock, velocityTracker } from "./gesture";
import { useReduced } from "./reduced";
import { shouldDismiss } from "./swipe";
import { releaseSpring } from "./tokens";

// Same commit distance as the back swipe it mirrors.
const OPEN_FRACTION = 0.35;
// The browser's click after a swipe is the swipe's own lift, not a tap.
const CLICK_GUARD_MS = 350;
// The page mounts a render after the swipe starts; an older drive belongs to no page.
const FRESH_MS = 400;
const OPENER = "[data-swipe-open]";
// Most library and search rows open a page, so a quick flick across one still changes tabs; only a deliberate drag opens.
const TAB_FLICK_PX_S = 700;

function isFlick(dx: number, ms: number): boolean {
  return ms > 0 && (Math.abs(dx) / ms) * 1000 > TAB_FLICK_PX_S;
}

/** The x a page rides while the finger swipes it open, handed from the row to the page. */
type Drive = { x: MotionValue<number>; at: number; taken: boolean; cancel: (() => void) | null };
type Active = { pointer: number; startX: number; width: number; el: HTMLElement; drive: Drive | null };
type Ev = PointerEvent<HTMLElement>;
type Handlers = { onPointerDown: (e: Ev) => void; onPointerMove: (e: Ev) => void; onPointerUp: (e: Ev) => void; onPointerCancel: (e: Ev) => void };

let pending: Drive | null = null;

/**
 * For a pushed page as it mounts: the finger's x if a swipe is opening it, so it follows the
 * finger in instead of running its own push. A swipe released short closes it again.
 */
export function useOpenDrive(onBack: () => void): MotionValue<number> | null {
  const [drive] = useState(() => {
    const d = pending;
    return d && !d.taken && performance.now() - d.at < FRESH_MS ? d : null;
  });
  useEffect(() => {
    if (!drive) return;
    drive.taken = true;
    drive.cancel = onBack;
  }, [drive, onBack]);
  return drive?.x ?? null;
}

/**
 * Swipe left on anything marked `data-swipe-open` to open its page, the finger carrying the page
 * in from the right edge. The marked element's own click opens it, so a tap and a swipe land on
 * the same page. Wraps the surface's other pointer handlers and gets the first say on each move.
 */
export function useSwipeOpen(inner: Handlers) {
  const reduce = useReduced();
  const active = useRef<Active | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const speed = useRef(velocityTracker());
  const swipedAt = useRef(-Infinity);

  const lock = useHorizontalLock((e, dx, from) => {
    const el = opener.current;
    if (dx >= 0 || !el || isFlick(dx, e.timeStamp - from.t)) return;
    const width = e.currentTarget.offsetWidth || window.innerWidth;
    e.currentTarget.setPointerCapture(e.pointerId);
    speed.current = velocityTracker();
    speed.current.push(from.x, from.t);
    speed.current.push(e.clientX, e.timeStamp);
    const drive = reduce ? null : { x: motionValue(width + dx), at: performance.now(), taken: false, cancel: null };
    active.current = { pointer: e.pointerId, startX: e.clientX - dx, width, el, drive };
    if (!drive) return;
    pending = drive;
    el.click();
  });

  const finish = (e: Ev, cancelled: boolean) => {
    const a = active.current;
    active.current = null;
    if (!a) return;
    swipedAt.current = performance.now();
    const v = speed.current.read();
    const open = !cancelled && shouldDismiss(a.startX - e.clientX, -v, a.width, OPEN_FRACTION);
    if (!a.drive) {
      if (open) a.el.click();
      return;
    }
    const drive = a.drive;
    if (open) {
      void animate(drive.x, 0, releaseSpring(v));
      return;
    }
    void animate(drive.x, a.width, releaseSpring(v)).then(() => drive.cancel?.());
  };

  const mine = (e: Ev) => active.current?.pointer === e.pointerId;

  return {
    onPointerDown: (e: Ev) => {
      opener.current = e.target instanceof Element ? e.target.closest<HTMLElement>(OPENER) : null;
      lock.onPointerDown(e);
      inner.onPointerDown(e);
    },
    onPointerMove: (e: Ev) => {
      const a = active.current;
      if (a && mine(e)) {
        a.drive?.x.set(Math.max(0, a.width + Math.min(0, e.clientX - a.startX)));
        speed.current.push(e.clientX, e.timeStamp);
        return;
      }
      lock.onPointerMove(e);
      if (!active.current) inner.onPointerMove(e);
    },
    onPointerUp: (e: Ev) => {
      if (mine(e)) finish(e, false);
      lock.onPointerUp();
      inner.onPointerUp(e);
    },
    onPointerCancel: (e: Ev) => {
      if (mine(e)) finish(e, true);
      lock.onPointerCancel();
      inner.onPointerCancel(e);
    },
    onClickCapture: (e: MouseEvent) => {
      if (!e.nativeEvent.isTrusted || performance.now() - swipedAt.current > CLICK_GUARD_MS) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}
