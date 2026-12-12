import { useEffect, type RefObject } from "react";
import { useReducedMotion } from "motion/react";
import { watchPull } from "../PullToRefresh";

// Past this the hero is gone under the bar, so scrolling further writes nothing.
const RANGE_PX = 420;

function onScrollPaint(back: HTMLElement, cover: HTMLElement, y: number) {
  const t = Math.min(Math.max(y, 0), RANGE_PX);
  const k = t / RANGE_PX;
  back.style.transition = "none";
  cover.style.transition = "none";
  back.style.transform = `translate3d(0, ${(t * 0.45).toFixed(1)}px, 0)`;
  cover.style.transform = `scale(${(1 - k * 0.12).toFixed(4)})`;
  cover.style.opacity = (1 - k * 0.7).toFixed(3);
}

function onPullPaint(back: HTMLElement, cover: HTMLElement, dist: number, transition: string) {
  const timing = transition ? `transform ${transition}` : "none";
  back.style.transition = timing;
  cover.style.transition = timing;
  back.style.transform = dist > 0 ? `scale(${(1 + dist / 380).toFixed(4)})` : "";
  cover.style.transform = dist > 0 ? `scale(${(1 + dist / 1400).toFixed(4)})` : "";
}

/**
 * The album hero's depth: on scroll the blurred backdrop trails the page and the cover sinks
 * back; on a pull the backdrop stretches into the gap. Transform and opacity only.
 */
export function useHeroParallax(backRef: RefObject<HTMLElement | null>, coverRef: RefObject<HTMLElement | null>) {
  const reduce = useReducedMotion();

  useEffect(() => {
    const back = backRef.current;
    const cover = coverRef.current;
    const scroller = back?.closest<HTMLElement>(".ph-scroll");
    if (reduce || !back || !cover || !scroller) return;
    let frame = 0;
    let lastY = -1;
    const paint = () => {
      frame = 0;
      const y = scroller.scrollTop;
      if ((y > RANGE_PX && lastY > RANGE_PX) || y === lastY) return;
      lastY = y;
      onScrollPaint(back, cover, y);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    scroller.addEventListener("scroll", onScroll, { passive: true });
    const unwatch = watchPull(scroller, (dist, transition) => {
      lastY = -1;
      onPullPaint(back, cover, dist, transition);
    });
    return () => {
      scroller.removeEventListener("scroll", onScroll);
      unwatch();
      cancelAnimationFrame(frame);
    };
  }, [backRef, coverRef, reduce]);
}
