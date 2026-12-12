import { useEffect, useRef, useState } from "react";

// UIKit swaps titles once most of the big one has gone under the bar, not when its first pixel does.
const SHOWN_RATIO = 0.4;

/**
 * iOS large title: `under` turns true once the page's big title has scrolled beneath its
 * navigation bar, so the bar can show the small centered copy. Watches the title itself,
 * so it is right for any header height (album covers, heroes, plain titles).
 */
export function useLargeTitle<T extends HTMLElement>() {
  const titleRef = useRef<T>(null);
  const [under, setUnder] = useState(false);

  useEffect(() => {
    const title = titleRef.current;
    const scroller = title?.closest<HTMLElement>(".ph-scroll");
    if (!title || !scroller) return;
    const barH = scroller.querySelector<HTMLElement>(".ph-nav")?.offsetHeight ?? 48;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e) return;
        const top = e.rootBounds?.top ?? 0;
        setUnder(e.intersectionRatio < SHOWN_RATIO && e.boundingClientRect.top < top);
      },
      { root: scroller, rootMargin: `-${barH}px 0px 0px 0px`, threshold: [0, SHOWN_RATIO, 1] },
    );
    io.observe(title);
    return () => io.disconnect();
  }, []);

  return { titleRef, under };
}
