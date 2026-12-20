import { useEffect, useRef, type CSSProperties } from "react";
import { BUILD_EDITION } from "@/lib/buildChannel";
import { IrisShutter } from "./BuildPlate";

// Music keeps its own shutter and brand mounted but hidden once visited, earlier in the DOM.
function shown(selector: string) {
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    if (el.offsetParent !== null) return el;
  }
  return null;
}

function spinOf(el: Element | null) {
  return el?.getAnimations().find((a) => (a as CSSAnimation).animationName === "rf-iris-spin");
}

/**
 * The frame's shutter, continued inside a tab shape that hangs from the title band. Place it first in a
 * positioned shape; it fills and clips to it. Renders nothing in release builds.
 */
export function BuildIrisFill({ ink = "var(--accent)" }: { ink?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!BUILD_EDITION) return;
    let raf = 0;
    let last = "";
    // Tab shapes slide and stretch with a layout spring, so everything is re-read every frame.
    const follow = () => {
      raf = requestAnimationFrame(follow);
      const el = ref.current;
      const hub = shown("[data-rf-iris-main] .rf-build-iris");
      const band = shown("[data-rf-brand]");
      const host = el?.parentElement;
      if (!el || !hub || !band || !host) return;
      const own = host.getBoundingClientRect();
      // The spring scales the shape; scaling the copy back keeps the blades straight while it moves.
      const box = getComputedStyle(host);
      const sx = own.width / (parseFloat(box.width) || own.width);
      const sy = own.height / (parseFloat(box.height) || own.height);
      const h = hub.getBoundingClientRect();
      const next = [
        sx.toFixed(4),
        sy.toFixed(4),
        (h.left + h.width / 2 - own.left).toFixed(1),
        (h.top + h.height / 2 - own.top).toFixed(1),
        // Shapes start a few px up inside the title band, where the frame's shutter already draws.
        Math.max(0, band.getBoundingClientRect().bottom - own.top).toFixed(1),
      ];
      const key = next.join();
      if (key !== last) {
        last = key;
        el.style.setProperty("--rf-iris-sx", next[0]);
        el.style.setProperty("--rf-iris-sy", next[1]);
        el.style.setProperty("--rf-iris-x", `${next[2]}px`);
        el.style.setProperty("--rf-iris-y", `${next[3]}px`);
        el.style.setProperty("--rf-iris-fill-top", `${next[4]}px`);
      }
      // The copy runs on the frame's own animation clock, so the blades meet at the seam.
      const main = spinOf(hub);
      const copy = spinOf(el.querySelector(".rf-build-iris"));
      if (main && copy && main.currentTime !== copy.currentTime) copy.currentTime = main.currentTime;
    };
    raf = requestAnimationFrame(follow);
    return () => cancelAnimationFrame(raf);
  }, []);

  if (!BUILD_EDITION) return null;
  return (
    <span
      ref={ref}
      aria-hidden
      className="rf-build-iris-fill pointer-events-none"
      style={{ "--rf-edition-ink": ink } as CSSProperties}
    >
      <IrisShutter />
    </span>
  );
}
