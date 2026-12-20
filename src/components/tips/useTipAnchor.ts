import { useLayoutEffect, useState } from "react";
import type { Box } from "./inkPaths";

function findVisible(anchor: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tip-anchor="${CSS.escape(anchor)}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.top < window.innerHeight && r.bottom > 0) return el;
  }
  return null;
}

/**
 * The box of the control a tip is about, re-measured every frame while the tip is up so the trail stays on it
 * through dock slides, scrolls and window resizes. Null when nothing with that anchor is on screen. Measured before
 * paint, so a tip with a target never flashes in the corner first.
 */
export function useTipAnchor(anchor: string | undefined): Box | null {
  const [box, setBox] = useState<Box | null>(null);

  useLayoutEffect(() => {
    if (!anchor) {
      setBox(null);
      return;
    }
    let el: HTMLElement | null = null;
    let last = "";
    let raf = 0;
    const tick = () => {
      if (!el?.isConnected || el.getBoundingClientRect().width === 0) el = findVisible(anchor);
      const r = el?.getBoundingClientRect();
      const next = r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null;
      const key = next ? `${next.x},${next.y},${next.w},${next.h}` : "";
      if (key !== last) {
        last = key;
        setBox(next);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);

  return box;
}

/** Window size, kept current so a parked or placed note follows a resize. */
export function useViewportSize(): { w: number; h: number } {
  const [size, setSize] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useLayoutEffect(() => {
    const onResize = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}
