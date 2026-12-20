import { useEffect, useRef, useState, type PointerEvent } from "react";
import { animate, useMotionValue, type MotionValue } from "motion/react";
import { LOCK_PX, sideScrollerAtStart, useHorizontalLock, velocityTracker } from "./gesture";
import { INSTANT, useReduced } from "./reduced";
import { shouldDismiss } from "./swipe";
import { DUR, releaseSpring } from "./tokens";

// Same commit distance as the back swipe and the tab pager, so every sideways gesture feels alike.
const COMMIT_FRACTION = 0.35;
// Spotify's drawer leaves a strip of the page showing, so a tap there closes it.
const MAX_WIDTH = 380;
const PAGE_SHOWING = 0.1;

type Ev = PointerEvent<HTMLElement>;
type Handlers = { onPointerDown: (e: Ev) => void; onPointerMove: (e: Ev) => void; onPointerUp: (e: Ev) => void; onPointerCancel: (e: Ev) => void };
type Drag = { pointer: number; startX: number; from: number };

function menuWidth(): number {
  return Math.min(MAX_WIDTH, Math.round(window.innerWidth * (1 - PAGE_SHOWING)));
}

export type SideMenu = {
  /** px the page has moved right: 0 closed, `width` open. */
  x: MotionValue<number>;
  width: number;
  open: boolean;
  show: () => void;
  hide: () => void;
  /** Wraps the page's own pointer handlers; a rightward swipe opens the menu first when `enabled`. */
  wrap: (inner: Handlers) => Handlers;
  /** For the open menu and the strip of page beside it: a leftward drag closes it. */
  closeDrag: Handlers;
  /** A tap on the dimmed page closes; the click a drag's lift sends does not. */
  tapClose: () => void;
};

// The browser's click after a drag is the drag's own lift, not a tap.
const CLICK_GUARD_MS = 350;

/**
 * A shelf scrolled to its start would still take a rightward drag as its own overscroll pan and cancel our
 * pointer, so the drawer never got it. Cancel that native pan before it starts; leftward drags still scroll the shelf.
 * The call waits for the same lock distance as the pointer side: a px of vertical jitter on the first move used
 * to give the touch back to the shelf, whose pan then cancelled the drawer mid-drag.
 */
function useShelfStartPan(enabled: { current: boolean }) {
  useEffect(() => {
    let start: { x: number; y: number } | null = null;
    let owned = false;
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      const stop = e.target instanceof Element ? e.target.closest(".ph-main") : null;
      owned = false;
      start = t && e.touches.length === 1 && stop && enabled.current && sideScrollerAtStart(e.target, stop) ? { x: t.clientX, y: t.clientY } : null;
    };
    const onMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!start || !t || !e.cancelable) return;
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      if (owned) {
        e.preventDefault();
        return;
      }
      if (Math.max(Math.abs(dx), dy) < LOCK_PX) {
        if (dx > dy) e.preventDefault();
        return;
      }
      if (dx > dy) {
        owned = true;
        e.preventDefault();
      } else start = null;
    };
    const opts = { capture: true, passive: false } as const;
    document.addEventListener("touchstart", onStart, opts);
    document.addEventListener("touchmove", onMove, opts);
    return () => {
      document.removeEventListener("touchstart", onStart, opts);
      document.removeEventListener("touchmove", onMove, opts);
    };
  }, [enabled]);
}

/**
 * Spotify's left drawer on mobile: the page slides right under the finger and dims while the menu comes in
 * beside it; a release past a third, or a flick, commits, anything less springs back.
 */
export function useSideMenu(enabled: boolean): SideMenu {
  const reduce = useReduced();
  const [width, setWidth] = useState(menuWidth);
  const x = useMotionValue(0);
  const [open, setOpen] = useState(false);
  const drag = useRef<Drag | null>(null);
  const speed = useRef(velocityTracker());
  const draggedAt = useRef(-Infinity);
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  useEffect(() => {
    const onResize = () => setWidth(menuWidth());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  useShelfStartPan(enabledRef);

  const settle = (to: number, velocity: number) => {
    setOpen(to > 0);
    void animate(x, to, reduce ? INSTANT : releaseSpring(velocity, DUR.sheetMedium));
  };

  const begin = (e: Ev, from: number, start: { x: number; t: number }) => {
    x.stop();
    drag.current = { pointer: e.pointerId, startX: start.x, from };
    e.currentTarget.setPointerCapture(e.pointerId);
    speed.current = velocityTracker();
    speed.current.push(start.x, start.t);
    follow(e);
  };

  function follow(e: Ev): boolean {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return false;
    x.set(Math.min(width, Math.max(0, d.from + e.clientX - d.startX)));
    speed.current.push(e.clientX, e.timeStamp);
    return true;
  }

  const release = (e: Ev, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return false;
    drag.current = null;
    draggedAt.current = performance.now();
    const v = speed.current.read();
    const moved = x.get() - d.from;
    if (cancelled) settle(d.from, 0);
    else if (d.from === 0) settle(shouldDismiss(moved, v, width, COMMIT_FRACTION) ? width : 0, v);
    else settle(shouldDismiss(-moved, -v, width, COMMIT_FRACTION) ? 0 : width, v);
    return true;
  };

  const openLock = useHorizontalLock((e, dx, from) => {
    if (dx > 0 && enabledRef.current) begin(e, 0, from);
  }, true, "drawer");
  const closeLock = useHorizontalLock((e, dx, from) => {
    if (dx < 0) begin(e, width, from);
  });

  const wrap = (inner: Handlers): Handlers => ({
    onPointerDown: (e) => {
      openLock.onPointerDown(e);
      inner.onPointerDown(e);
    },
    onPointerMove: (e) => {
      if (follow(e)) return;
      openLock.onPointerMove(e);
      if (!drag.current) inner.onPointerMove(e);
    },
    onPointerUp: (e) => {
      release(e, false);
      openLock.onPointerUp();
      inner.onPointerUp(e);
    },
    onPointerCancel: (e) => {
      release(e, true);
      openLock.onPointerCancel();
      inner.onPointerCancel(e);
    },
  });

  const closeDrag: Handlers = {
    onPointerDown: closeLock.onPointerDown,
    onPointerMove: (e) => {
      if (!follow(e)) closeLock.onPointerMove(e);
    },
    onPointerUp: (e) => {
      release(e, false);
      closeLock.onPointerUp();
    },
    onPointerCancel: (e) => {
      release(e, true);
      closeLock.onPointerCancel();
    },
  };

  const hide = () => settle(0, 0);
  const tapClose = () => {
    if (performance.now() - draggedAt.current > CLICK_GUARD_MS) hide();
  };

  return { x, width, open, show: () => settle(width, 0), hide, wrap, closeDrag, tapClose };
}
