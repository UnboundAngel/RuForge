import { useEffect, useState } from "react";

export type TipAnchorPoint = { x: number; top: number };

function findVisible(anchor: string): HTMLElement | null {
  for (const el of document.querySelectorAll<HTMLElement>(`[data-tip-anchor="${anchor}"]`)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.top < window.innerHeight && r.bottom > 0) return el;
  }
  return null;
}

/**
 * Where the tip's arrow should point, re-measured every frame while the tip is up so it stays
 * attached through dock slides and window resizes. Null when nothing with that anchor is on screen.
 */
export function useTipAnchor(anchor: string | undefined): TipAnchorPoint | null {
  const [point, setPoint] = useState<TipAnchorPoint | null>(null);

  useEffect(() => {
    if (!anchor) {
      setPoint(null);
      return;
    }
    let el: HTMLElement | null = null;
    let last = "";
    let raf = 0;
    const tick = () => {
      if (!el?.isConnected || el.getBoundingClientRect().width === 0) el = findVisible(anchor);
      const r = el?.getBoundingClientRect();
      const next = r ? { x: Math.round(r.left + r.width / 2), top: Math.round(r.top) } : null;
      const key = next ? `${next.x},${next.top},${window.innerWidth}` : "";
      if (key !== last) {
        last = key;
        setPoint(next);
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [anchor]);

  return point;
}
