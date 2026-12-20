import type { MotionValue } from "motion/react";

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const SCRIM_MAX = 0.6;
const PAGE_BG = "#0a0a0a";

/**
 * Moves the page scrim, the tab bar and the page color with the sheet. Each frame writes one property onto the element
 * that needs it: a custom property on <html> would restyle every element on the page per frame and drop frames on phones.
 */
export function followSheet(progress: MotionValue<number>, rigid: boolean): () => void {
  const root = document.documentElement;
  let dock: HTMLElement | null = null;
  let scrim: HTMLElement | null = null;
  let tinted = -1;
  const publish = (p: number) => {
    if (!scrim?.isConnected) scrim = document.querySelector<HTMLElement>(".ph-scrim");
    if (scrim) scrim.style.opacity = String((1 - p) * SCRIM_MAX);
    if (!rigid) return;
    if (!dock?.isConnected) dock = document.querySelector<HTMLElement>(".ph-dock");
    // The tab bar rises in once the sheet has dropped part way.
    if (dock) dock.style.transform = `translate3d(0, ${(1 - clamp01((p - 0.3) / 0.4)) * 100}%, 0)`;
    // Behind the status bar the page wears the sheet's color while it is nearly up; only that last stretch repaints.
    const tint = Math.round(clamp01(1 - p * 6) * 100);
    if (tint === tinted) return;
    tinted = tint;
    root.style.backgroundColor = tint ? `color-mix(in srgb, var(--sheet-tint, ${PAGE_BG}) ${tint}%, ${PAGE_BG})` : "";
  };
  publish(progress.get());
  const off = progress.on("change", publish);
  return () => {
    off();
    scrim?.style.removeProperty("opacity");
    dock?.style.removeProperty("transform");
    root.style.removeProperty("background-color");
  };
}
