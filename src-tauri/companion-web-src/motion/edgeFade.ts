import { useEffect, type RefObject } from "react";

/** Which sides of a sideways scroller hide content; both false when everything fits. */
export function scrollEdges(scroll: HTMLElement) {
  const overflow = scroll.scrollWidth > scroll.clientWidth + 4;
  return {
    left: overflow && scroll.scrollLeft > 4,
    right: overflow && scroll.scrollLeft < scroll.scrollWidth - scroll.clientWidth - 4,
  };
}

function mark(el: HTMLElement, side: "left" | "right", on: boolean) {
  if (on) el.dataset[side === "left" ? "fadeLeft" : "fadeRight"] = "true";
  else delete el.dataset[side === "left" ? "fadeLeft" : "fadeRight"];
}

/** Marks the scroller with data-fade-left / data-fade-right so the shared mask fades only the sides that hide something. */
export function useEdgeFade(ref: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const sync = () => {
      const edges = scrollEdges(el);
      mark(el, "left", edges.left);
      mark(el, "right", edges.right);
    };
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    // Children growing in place (sub-filters opening) change scrollWidth without resizing the scroller.
    for (const child of el.children) ro.observe(child);
    el.addEventListener("scroll", sync, { passive: true });
    sync();
    return () => {
      el.removeEventListener("scroll", sync);
      ro.disconnect();
    };
  }, [ref]);
}
