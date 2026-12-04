// Long enough for a modal or page swap to mount and settle; short enough that a missing anchor gives up quietly.
const GIVE_UP_MS = 2000;

/**
 * Scrolls the `data-tip-anchor` element into view once the page a What's new tile opened has
 * rendered it. Call right after navigating; the target usually mounts a few frames later.
 */
export function revealAnchor(anchor: string): void {
  const start = performance.now();
  const tick = () => {
    const el = document.querySelector<HTMLElement>(`[data-tip-anchor="${anchor}"]`);
    if (el && el.getBoundingClientRect().height > 0) {
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
      return;
    }
    if (performance.now() - start < GIVE_UP_MS) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
