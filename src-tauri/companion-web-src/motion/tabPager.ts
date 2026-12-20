import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { animate, useMotionValue, useTransform, type MotionValue } from "motion/react";
import { LOCK_PX, useHorizontalLock, velocityTracker } from "./gesture";
import { INSTANT, useReduced } from "./reduced";
import { shouldDismiss } from "./swipe";
import { releaseSpring } from "./tokens";

// Same commit distance as the back swipe, so both sideways gestures feel alike.
const COMMIT_FRACTION = 0.35;
// Past the first or last tab the page still moves, at a third of the finger's distance.
const EDGE_RESIST = 0.3;
// A tab slot is about a third of the content's width, so the bar takes a flick at half the content swipe's speed.
const BAR_FLICK = 300;

type Drag = { pointer: number; startX: number; width: number; from: number };
type BarDrag = Drag & { moved: boolean };

function resist(raw: number, max: number): number {
  return raw < 0 ? raw * EDGE_RESIST : raw > max ? max + (raw - max) * EDGE_RESIST : raw;
}

/** Where a bar drag lands: the next tab the finger flicked toward, else the nearest one. */
function barTarget(p: number, v: number, max: number): number {
  const t = Math.abs(v) > BAR_FLICK ? (v > 0 ? Math.ceil(p) : Math.floor(p)) : Math.round(p);
  return Math.min(max, Math.max(0, t));
}

/**
 * Whole tab pages that follow the finger sideways and settle on release, the way Claude's
 * tab pager does: no dim and no scale, just the pages moving together. `page` is the
 * fractional tab index on screen, so a committed swipe never waits on a React render. The tab
 * bar's pill reads the same value: dragging the bar, swiping the content and tapping a tab
 * all move pill and pages as one. Under reduced motion a tap crossfades instead.
 */
export function useTabPager<T extends string>(tabs: readonly T[], current: T, onChange: (next: T) => void, enabled: boolean) {
  const reduce = useReduced();
  const index = tabs.indexOf(current);
  const max = tabs.length - 1;
  const page = useMotionValue(index);
  const [paging, setPaging] = useState(false);
  const pagingRef = useRef(false);
  const indexRef = useRef(index);
  indexRef.current = index;
  const drag = useRef<Drag | null>(null);
  const bar = useRef<BarDrag | null>(null);
  const speed = useRef(velocityTracker());
  // A settle that a newer gesture interrupted must not hide the neighbours the newer one shows.
  const run = useRef(0);

  const setBusy = (on: boolean) => {
    pagingRef.current = on;
    setPaging(on);
  };

  const grab = () => {
    run.current++;
    page.stop();
    speed.current = velocityTracker();
    setBusy(true);
  };

  const settle = (target: number, velocity: number) => {
    if (target !== indexRef.current) onChange(tabs[target]);
    const id = ++run.current;
    void animate(page, target, reduce ? INSTANT : releaseSpring(velocity)).then(() => {
      if (run.current === id) setBusy(false);
    });
  };

  // The tab itself drives the slide, so a control the pager never hears about (Home's search
  // button, a restored tab) moves the pages the same way a tap on the bar does.
  const slideTo = useRef((_: number) => {});
  slideTo.current = (target: number) => {
    if (pagingRef.current || page.get() === target) return;
    if (reduce) {
      page.set(target);
      return;
    }
    grab();
    settle(target, 0);
  };
  useLayoutEffect(() => slideTo.current(index), [index]);

  const select = (next: T) => {
    if (tabs.indexOf(next) !== indexRef.current) onChange(next);
    else if (!pagingRef.current && page.get() !== indexRef.current) settle(indexRef.current, 0);
  };

  // A flick can lift two moves after the lock, so the travel before the lock counts toward both distance and speed.
  const lock = useHorizontalLock((e, _dx, from) => {
    drag.current = { pointer: e.pointerId, startX: from.x, width: e.currentTarget.offsetWidth || window.innerWidth, from: page.get() };
    e.currentTarget.setPointerCapture(e.pointerId);
    grab();
    speed.current.push(from.x, from.t);
    follow(e);
  }, enabled);

  function follow(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return false;
    page.set(resist(d.from - (e.clientX - d.startX) / d.width, max));
    speed.current.push(e.clientX, e.timeStamp);
    return true;
  }

  const release = (e: PointerEvent<HTMLElement>, cancelled: boolean) => {
    const d = drag.current;
    if (!d || d.pointer !== e.pointerId) return;
    if (!cancelled) follow(e);
    drag.current = null;
    const v = speed.current.read();
    const moved = (d.from - page.get()) * d.width;
    const dir = Math.sign(moved);
    const next = Math.round(d.from) - dir;
    const go = dir !== 0 && next >= 0 && next <= max && shouldDismiss(Math.abs(moved), v * dir, d.width, COMMIT_FRACTION);
    settle(go ? next : Math.round(d.from), -v / d.width);
  };

  const handlers = {
    onPointerDown: lock.onPointerDown,
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!follow(e)) lock.onPointerMove(e);
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      release(e, false);
      lock.onPointerUp();
    },
    onPointerCancel: (e: PointerEvent<HTMLElement>) => {
      release(e, true);
      lock.onPointerCancel();
    },
  };

  /** The tab bar's own drag: one slot of finger travel is one tab, so the pill stays under the finger. */
  const barDrag = {
    down: (e: PointerEvent<HTMLElement>, slot: number) => {
      bar.current = { pointer: e.pointerId, startX: e.clientX, width: slot, from: page.get(), moved: false };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    move: (e: PointerEvent<HTMLElement>) => {
      const d = bar.current;
      if (!d || d.pointer !== e.pointerId) return;
      const dx = e.clientX - d.startX;
      if (!d.moved && Math.abs(dx) < LOCK_PX) return;
      if (!d.moved) {
        d.moved = true;
        grab();
      }
      page.set(resist(d.from + dx / d.width, max));
      speed.current.push(e.clientX);
    },
    /** True when the finger dragged; false leaves the release to the caller as a tap. */
    up: (e: PointerEvent<HTMLElement>): boolean => {
      const d = bar.current;
      if (!d || d.pointer !== e.pointerId) return false;
      bar.current = null;
      if (!d.moved) return false;
      const v = speed.current.read();
      settle(barTarget(page.get(), v, max), v / d.width);
      return true;
    },
  };

  return { page, paging, handlers, select, barDrag };
}

/** One tab's x, in its own widths from where the pager sits. */
export function usePagerX(page: MotionValue<number>, slot: number): MotionValue<string> {
  return useTransform(page, (p) => `${(slot - p) * 100}%`);
}
