import { useEffect, useRef, type RefObject } from "react";
import type { MotionValue } from "motion/react";

const SLOP_PX = 8;
// The most a pull past the tallest detent can stretch the sheet, however far the finger goes.
const RUBBER_PX = 120;
// Only the last stretch of the move counts toward the release speed, like UIKit.
const VELOCITY_WINDOW_MS = 100;
// A click that lands this soon after a drag ends belongs to the drag, not to the row under it.
const CLICK_GUARD_MS = 300;

type Options = {
  y: MotionValue<number>;
  /** The highest the panel may sit (its tallest detent); past it the pull rubber-bands. */
  top: () => number;
  enabled: boolean;
  onStart: () => void;
  /** px/s, positive downward. */
  onRelease: (velocity: number) => void;
};

type Gesture = {
  x0: number;
  y0: number;
  from: number;
  scroller: HTMLElement | null;
  state: "pending" | "drag" | "off";
  samples: { t: number; y: number }[];
};

function scrollerOf(target: EventTarget | null, root: HTMLElement): HTMLElement | null {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== root) {
    if (el.scrollHeight > el.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(el).overflowY)) return el;
    el = el.parentElement;
  }
  return null;
}

/** UIKit's rubber band: resistance grows the further past the edge the finger goes. */
function rubber(over: number, size: number): number {
  return (1 - 1 / ((over * 0.55) / Math.max(1, size) + 1)) * size;
}

function velocityOf(samples: Gesture["samples"]): number {
  const last = samples[samples.length - 1];
  const first = samples.find((s) => last.t - s.t <= VELOCITY_WINDOW_MS) ?? last;
  const dt = last.t - first.t;
  return dt > 0 ? ((last.y - first.y) / dt) * 1000 : 0;
}

/**
 * Drags a bottom sheet from anywhere on it. Inside a scroller the sheet takes over only when the
 * list is at its top and the finger pulls down, or when the sheet can still grow and the finger
 * pushes up; otherwise the list scrolls. Touch moves the sheet owns are cancelled before the
 * browser starts a scroll, so iOS never steals the gesture midway.
 */
export function useSheetDrag(ref: RefObject<HTMLElement | null>, opts: Options) {
  const live = useRef(opts);
  live.current = opts;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let g: Gesture | null = null;
    let endedAt = -Infinity;

    const owns = (dx: number, dy: number) => {
      if (!g || Math.abs(dx) > Math.abs(dy)) return false;
      const o = live.current;
      const expanded = o.y.get() <= o.top() + 1;
      const s = g.scroller;
      return !s || (dy > 0 && s.scrollTop <= 0) || (dy < 0 && !expanded);
    };

    const begin = (x: number, y: number, target: EventTarget | null) => {
      if (!live.current.enabled) return;
      if (target instanceof Element && target.closest("input, textarea, select, [role='slider']")) return;
      g = { x0: x, y0: y, from: 0, scroller: scrollerOf(target, el), state: "pending", samples: [] };
    };

    const move = (x: number, y: number, t: number): boolean => {
      if (!g || g.state === "off") return false;
      if (g.state === "pending") {
        const dx = x - g.x0;
        const dy = y - g.y0;
        if (Math.abs(dx) < SLOP_PX && Math.abs(dy) < SLOP_PX) return owns(dx, dy);
        if (!owns(dx, dy)) {
          g.state = "off";
          return false;
        }
        g.state = "drag";
        g.y0 = y;
        g.from = live.current.y.get();
        live.current.onStart();
      }
      const o = live.current;
      const top = o.top();
      const raw = g.from + (y - g.y0);
      o.y.set(raw < top ? top - rubber(top - raw, RUBBER_PX) : raw);
      g.samples.push({ t, y });
      if (g.samples.length > 8) g.samples.shift();
      return true;
    };

    const end = (t: number, cancelled: boolean) => {
      const done = g;
      g = null;
      if (!done || done.state !== "drag") return;
      endedAt = t;
      live.current.onRelease(cancelled || done.samples.length === 0 ? 0 : velocityOf(done.samples));
    };

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) {
        end(e.timeStamp, true);
        return;
      }
      begin(e.touches[0].clientX, e.touches[0].clientY, e.target);
    };
    const onTouchMove = (e: TouchEvent) => {
      const p = e.touches[0];
      if (p && move(p.clientX, p.clientY, e.timeStamp) && e.cancelable) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => end(e.timeStamp, e.type === "touchcancel");

    const onMouseMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") move(e.clientX, e.clientY, e.timeStamp);
    };
    const onMouseUp = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("pointerup", onMouseUp);
      end(e.timeStamp, false);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || e.button !== 0) return;
      begin(e.clientX, e.clientY, e.target);
      window.addEventListener("pointermove", onMouseMove);
      window.addEventListener("pointerup", onMouseUp);
    };
    const onClick = (e: MouseEvent) => {
      if (e.timeStamp - endedAt < CLICK_GUARD_MS) {
        e.preventDefault();
        e.stopPropagation();
      }
    };

    el.addEventListener("touchstart", onTouchStart, { passive: true });
    el.addEventListener("touchmove", onTouchMove, { passive: false });
    el.addEventListener("touchend", onTouchEnd);
    el.addEventListener("touchcancel", onTouchEnd);
    el.addEventListener("pointerdown", onPointerDown);
    el.addEventListener("click", onClick, true);
    return () => {
      el.removeEventListener("touchstart", onTouchStart);
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("touchend", onTouchEnd);
      el.removeEventListener("touchcancel", onTouchEnd);
      el.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("click", onClick, true);
      window.removeEventListener("pointermove", onMouseMove);
      window.removeEventListener("pointerup", onMouseUp);
    };
  }, [ref]);
}
