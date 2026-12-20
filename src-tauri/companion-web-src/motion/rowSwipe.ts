import { useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { animate, useMotionValue } from "motion/react";
import { useHorizontalLock, velocityTracker } from "./gesture";
import { INSTANT, useReduced } from "./reduced";
import { releaseSpring } from "./tokens";
import { haptic } from "../haptic";

// Spotify arms the action about a third of the way across and never past a thumb's reach.
const ARM_FRACTION = 0.3;
const ARM_MAX_PX = 120;
const FREE_FRACTION = 0.45;
const CLICK_GUARD_MS = 350;

function resist(dx: number, width: number): number {
  const free = width * FREE_FRACTION;
  const a = Math.abs(dx);
  return Math.sign(dx) * (a <= free ? a : free + (a - free) * 0.25);
}

type Drag = { id: number; startX: number; width: number };

/**
 * A row that follows the finger sideways, arms an action past a threshold with a tap of the
 * haptic engine, runs it on release and springs home. Once it locks it keeps the move from the
 * tab pager and the back swipe above it; edge starts still go to the back swipe.
 */
export function useRowSwipe(enabled: boolean, onRight: () => void, onLeft: () => void) {
  const reduce = useReduced();
  const x = useMotionValue(0);
  const [armed, setArmed] = useState(0);
  const [moving, setMoving] = useState(false);
  const armedRef = useRef(0);
  const drag = useRef<Drag | null>(null);
  const speed = useRef(velocityTracker());
  const swipedAt = useRef(0);

  const arm = (next: number) => {
    if (next === armedRef.current) return;
    armedRef.current = next;
    setArmed(next);
    if (next) haptic();
  };

  function follow(e: PointerEvent<HTMLElement>): boolean {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return false;
    const dx = e.clientX - d.startX;
    x.set(resist(dx, d.width));
    speed.current.push(e.clientX, e.timeStamp);
    arm(Math.abs(dx) >= Math.min(ARM_MAX_PX, d.width * ARM_FRACTION) ? Math.sign(dx) : 0);
    return true;
  }

  const lock = useHorizontalLock((e, _dx, from) => {
    drag.current = { id: e.pointerId, startX: from.x, width: e.currentTarget.offsetWidth || window.innerWidth };
    e.currentTarget.setPointerCapture(e.pointerId);
    speed.current = velocityTracker();
    speed.current.push(from.x, from.t);
    setMoving(true);
    follow(e);
  }, enabled);

  const release = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    swipedAt.current = performance.now();
    const fired = cancelled ? 0 : armedRef.current;
    armedRef.current = 0;
    if (fired > 0) onRight();
    else if (fired < 0) onLeft();
    const settle = reduce ? INSTANT : releaseSpring(speed.current.read());
    const done = () => {
      setArmed(0);
      setMoving(false);
    };
    animate(x, 0, { ...settle, onComplete: done });
  };

  return {
    x,
    armed,
    /** True from the moment the row locks sideways until it has settled home. */
    moving,
    handlers: {
      onPointerDown: lock.onPointerDown,
      onPointerMove: (e: PointerEvent<HTMLElement>) => {
        if (!follow(e)) lock.onPointerMove(e);
        if (drag.current) e.stopPropagation();
      },
      onPointerUp: (e: PointerEvent<HTMLElement>) => {
        release(e, false);
        lock.onPointerUp();
      },
      onPointerCancel: (e: PointerEvent<HTMLElement>) => {
        release(e, true);
        lock.onPointerCancel();
      },
      onClickCapture: (e: MouseEvent<HTMLElement>) => {
        if (performance.now() - swipedAt.current > CLICK_GUARD_MS) return;
        e.stopPropagation();
        e.preventDefault();
      },
    },
  };
}
