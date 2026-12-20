import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import { animate, useMotionValue, useTransform, type AnimationPlaybackControls } from "motion/react";
import { REDUCED_FADE, useReduced } from "./reduced";
import { flingTransition, shouldDismiss } from "./swipe";
import { useSheetDrag } from "./sheetDrag";
import { DUR, releaseSpring, sheetSpring } from "./tokens";

type SheetKind = "full" | "medium" | "short";

const OPEN_DUR: Record<SheetKind, number> = { full: DUR.sheetFull, medium: DUR.sheetMedium, short: DUR.sheetShort };
const SCRIM_OPACITY = 0.6;
// How far ahead a release looks when picking a detent: a quick flick reaches the next one.
const PROJECT_S = 0.2;

type Options = {
  open: boolean;
  onClose: () => void;
  /** Fractions of the panel's height on screen, smallest first. It opens at the first. */
  detents?: readonly number[];
  kind?: SheetKind;
};

function nearest(values: number[], to: number): number {
  let best = 0;
  values.forEach((v, i) => {
    if (Math.abs(v - to) < Math.abs(values[best] - to)) best = i;
  });
  return best;
}

/**
 * A bottom sheet with detents. The panel tracks the finger 1:1 from anywhere on it; on release it
 * projects the finger's speed, settles on the nearest detent from that speed, or closes. The scrim
 * is tied to the panel's position, so it dims as the sheet rises and clears as it is pulled down.
 */
export function useDetentSheet(ref: RefObject<HTMLElement | null>, { open, onClose, detents = [1], kind = "full" }: Options) {
  const reduce = useReduced();
  const [h, setH] = useState(() => window.innerHeight);
  const y = useMotionValue(window.innerHeight);
  const fade = useMotionValue(1);
  const at = useRef(0);
  const flung = useRef(0);
  const run = useRef<AnimationPlaybackControls | null>(null);
  const stops = detents.map((d) => h * (1 - d));
  const geo = useRef({ h, stops });
  geo.current = { h, stops };

  const dim = useTransform([y, fade], ([yy, f]: number[]) => {
    const { h: height, stops: s } = geo.current;
    const shown = Math.min(1, Math.max(0, (height - yy) / Math.max(1, height - s[0])));
    return SCRIM_OPACITY * shown * f;
  });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setH(el.offsetHeight || window.innerHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);

  const target = open ? stops[Math.min(at.current, stops.length - 1)] : h;
  useLayoutEffect(() => {
    if (reduce) {
      y.set(target);
      const fadeRun = animate(fade, open ? 1 : 0, REDUCED_FADE);
      return () => fadeRun.stop();
    }
    fade.set(1);
    const v = flung.current;
    flung.current = 0;
    run.current = animate(y, target, v ? flingTransition(v) : sheetSpring(OPEN_DUR[kind]));
    return () => run.current?.stop();
  }, [open, target, reduce, kind, y, fade]);

  useLayoutEffect(() => {
    if (!open) at.current = 0;
  }, [open]);

  const settle = (i: number, velocity = 0) => {
    at.current = i;
    run.current?.stop();
    run.current = animate(y, geo.current.stops[i], reduce ? { duration: 0 } : releaseSpring(velocity));
  };

  const onRelease = (velocity: number) => {
    const { h: height, stops: s } = geo.current;
    const cur = y.get();
    if (cur >= s[0] - 1 && shouldDismiss(cur - s[0], velocity, height - s[0])) {
      flung.current = velocity;
      onClose();
      return;
    }
    settle(nearest(s, cur + velocity * PROJECT_S), velocity);
  };

  useSheetDrag(ref, {
    y,
    top: () => geo.current.stops[geo.current.stops.length - 1],
    enabled: open,
    onStart: () => run.current?.stop(),
    onRelease,
  });

  return {
    dim,
    panelStyle: { y, opacity: fade },
    /** The grabber's tap: steps to the next detent, or closes a sheet that has only one. */
    cycle: () => {
      if (stops.length < 2) onClose();
      else settle((at.current + 1) % stops.length);
    },
  };
}
