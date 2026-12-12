import { useEffect, useRef, type RefObject } from "react";
import { useIsPresent, type MotionValue } from "motion/react";

// UIKit's push: the page underneath trails a third of the way behind the one on top.
const PARALLAX = 0.3;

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
 * Slides the page under a pushed layer along with that layer's x. Uses the standalone
 * `translate` property so it never fights the transform motion writes on the page below.
 * A page that zoomed open only engages once it is dragged or leaves, since its beneath is
 * still visible while it grows.
 */
export function useBeneathParallax(ref: RefObject<HTMLElement | null>, x: MotionValue<number | string>, slideIn: boolean) {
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
