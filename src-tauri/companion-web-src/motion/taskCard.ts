import { useEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { animate, useDragControls, useIsPresent, useMotionValue, useTransform, type MotionValue, type PanInfo } from "motion/react";
import { useHorizontalLock } from "./gesture";
import { INSTANT, useReduced } from "./reduced";
import { shouldDismiss } from "./swipe";
import { DUR, releaseSpring } from "./tokens";

// UIKit's push: the page underneath trails a third of the way behind the one on top.
const PARALLAX = 0.3;
// How dark the page underneath gets while a card fully covers it.
const BENEATH_DIM = 0.45;
const BACK_FRACTION = 0.35;

function beneathOf(layer: HTMLElement): HTMLElement | null {
  for (let el = layer.previousElementSibling; el; el = el.previousElementSibling) {
    if (el instanceof HTMLElement && (el.classList.contains("ph-scroll") || el.classList.contains("ph-layer")) && !el.hidden) return el;
  }
  return null;
}

function toPx(v: number | string, width: number): number {
  return typeof v === "number" ? v : v.endsWith("%") ? (parseFloat(v) / 100) * width : parseFloat(v);
}

/**
 * Slides the page under a card along with the card's x. Uses the standalone `translate`
 * property so it never fights the transform motion writes on the page below. A card that
 * zoomed open only engages once it is dragged or leaves, since its beneath is still visible
 * while it grows.
 */
function useBeneathParallax(ref: RefObject<HTMLElement | null>, x: MotionValue<number | string>, slideIn: boolean) {
  const engaged = useRef(slideIn);
  const paintRef = useRef<() => void>(() => {});
  const present = useIsPresent();

  useEffect(() => {
    const layer = ref.current;
    const below = layer ? beneathOf(layer) : null;
    if (!layer || !below) return;
    let width = layer.offsetWidth || window.innerWidth;
    const paint = () => {
      if (!engaged.current) return;
      const shift = -PARALLAX * Math.max(0, width - toPx(x.get(), width));
      below.style.translate = shift < -0.5 ? `${shift}px 0` : "";
    };
    paintRef.current = () => {
      width = layer.offsetWidth || width;
      paint();
    };
    paint();
    const stop = x.on("change", paint);
    return () => {
      stop();
      below.style.translate = "";
    };
  }, [ref, x]);

  useEffect(() => {
    if (present) return;
    engaged.current = true;
    paintRef.current();
  }, [present]);

  return () => {
    engaged.current = true;
    paintRef.current();
  };
}

/**
 * A full-screen page that follows the finger 1:1 to the right over a darkened page, flat like
 * the iOS back swipe, and either flies off or springs home from the finger's speed.
 * `dim` drives a scrim the caller renders just below the card. `driven` is the x a swipe is
 * opening the card with, so the scrim and the page below track that swipe too.
 */
export function useTaskCard(ref: RefObject<HTMLElement | null>, onBack: () => void, zoomed: boolean, driven: MotionValue<number> | null = null) {
  const reduce = useReduced();
  const drag = useDragControls();
  const own = useMotionValue<number | string>(0);
  const x = (driven ?? own) as MotionValue<number | string>;
  const [swiped, setSwiped] = useState(false);
  const fade = useMotionValue(zoomed ? 0 : 1);
  const dim = useTransform(() => {
    const width = ref.current?.offsetWidth || window.innerWidth;
    const covered = 1 - Math.min(1, Math.max(0, toPx(x.get(), width) / width));
    return BENEATH_DIM * covered * fade.get();
  });
  const engage = useBeneathParallax(ref, x, !zoomed);
  const present = useIsPresent();

  useEffect(() => {
    if (!zoomed) return;
    const run = animate(fade, 1, reduce ? INSTANT : { duration: DUR.zoomOpen });
    return () => run.stop();
  }, [zoomed, fade, reduce]);

  useEffect(() => {
    if (present || !zoomed || swiped) return;
    animate(fade, 0, reduce ? INSTANT : { duration: DUR.zoomClose });
  }, [present, zoomed, swiped, fade, reduce]);

  const lock = useHorizontalLock((e, dx) => {
    if (dx <= 0) return;
    engage();
    drag.start(e);
  }, true, "back");

  const onDragEnd = (_: unknown, info: PanInfo) => {
    const width = ref.current?.offsetWidth ?? window.innerWidth;
    if (shouldDismiss(info.offset.x, info.velocity.x, width, BACK_FRACTION)) {
      // The card's exit is read from its last render, so the swipe has to be rendered before the pop removes it.
      flushSync(() => setSwiped(true));
      onBack();
      return;
    }
    // Runs after drag's own snap back starts, so this replaces it with a settle from the finger's speed.
    animate(x, 0, reduce ? INSTANT : releaseSpring(info.velocity.x));
  };

  return {
    x,
    dim,
    swiped,
    lock,
    dragProps: {
      drag: "x" as const,
      dragControls: drag,
      dragListener: false,
      dragMomentum: false,
      dragConstraints: { left: 0, right: 0 },
      dragElastic: { left: 0, right: 1 },
      onDragEnd,
    },
  };
}
