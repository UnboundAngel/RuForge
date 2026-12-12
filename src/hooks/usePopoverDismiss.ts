import { useEffect, useRef, type RefObject } from "react";

/**
 * A floating menu opened from inside the popover (a preset picker) portals to body too, so it is
 * "outside". While one is up it owns the pointer and Escape: the first click or Escape closes the
 * menu, not the popover under it.
 */
function menuOpenAbove(): boolean {
  return document.querySelector("[data-music-menu-panel]") !== null;
}

/** Closes a portaled popover on Escape or a mousedown outside every given element. */
export function usePopoverDismiss(
  open: boolean,
  close: () => void,
  refs: readonly RefObject<HTMLElement | null>[],
) {
  const live = useRef({ close, refs });
  live.current = { close, refs };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || menuOpenAbove()) return;
      // The popover owns Escape, so the dialog under it stays open.
      e.stopPropagation();
      live.current.close();
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (menuOpenAbove() || live.current.refs.some((r) => r.current?.contains(t))) return;
      live.current.close();
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDown, true);
    };
  }, [open]);
}
