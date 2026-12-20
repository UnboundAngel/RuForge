import { useEffect, useRef, useState } from "react";

// UIKit swaps titles once most of the big one has gone under the bar, not when its first pixel does.
const SHOWN_RATIO = 0.4;
// The bar's fill follows the scroll over this distance before the title reaches it, so it never snaps on.
const FILL_PX = 72;

/**
 * iOS large title: `under` turns true once the page's big title has scrolled beneath its
 * navigation bar, so the bar can show the small centered copy. Watches the title itself,
 * so it is right for any header height (album covers, heroes, plain titles). The bar's fill
 * rides `--nav-fill` (0 to 1), written straight to the bar so scrolling never re-renders.
 */
export function useLargeTitle<T extends HTMLElement>() {
  const titleRef = useRef<T>(null);
  const [under, setUnder] = useState(false);

  useEffect(() => {
    const title = titleRef.current;
    const scroller = title?.closest<HTMLElement>(".ph-scroll");
    if (!title || !scroller) return;
    const nav = scroller.querySelector<HTMLElement>(".ph-nav");
    const barH = nav?.offsetHeight ?? 48;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        const top = e.rootBounds?.top ?? 0;
        setUnder(e.intersectionRatio < SHOWN_RATIO && e.boundingClientRect.top < top);
      },
      { root: scroller, rootMargin: `-${barH}px 0px 0px 0px`, threshold: [0, SHOWN_RATIO, 1] },
    );
    io.observe(title);

    let frame = 0;
    const paint = () => {
      frame = 0;
      const gap = title.getBoundingClientRect().top - scroller.getBoundingClientRect().top - barH;
      const fill = Math.min(1, Math.max(0, 1 - gap / FILL_PX));
      nav?.style.setProperty("--nav-fill", fill.toFixed(3));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(paint);
    };
    paint();
    scroller.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      io.disconnect();
      scroller.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return { titleRef, under };
}
