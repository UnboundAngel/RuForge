import { useLayoutEffect, useState, type RefObject } from "react";

/** Live clientWidth of an element, used to size the compact search field. */
export function useRowInnerWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    // No sync seed: reading clientWidth here forces layout and a second render inside Settings' first frame.
    // The observer's first callback delivers the width right after.
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}
