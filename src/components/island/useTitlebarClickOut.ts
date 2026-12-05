import { useEffect, useRef, type RefObject } from "react";

/**
 * The click-out backdrop stops at the title bar: the app shell's rounded clip-path makes it a
 * stacking context, so the window controls inside it can never sit above a backdrop portaled
 * outside it, and minimize and close lost hover. Title bar presses dismiss through here instead.
 */
export function useTitlebarClickOut(
  active: boolean,
  backdropRef: RefObject<HTMLElement | null>,
  islandRef: RefObject<HTMLElement | null>,
  onDismiss: () => void,
): void {
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    if (!active) return;
    const onPointerDown = (e: PointerEvent) => {
      const backdrop = backdropRef.current;
      if (!backdrop || e.clientY >= backdrop.getBoundingClientRect().top) return;
      if (e.target instanceof Node && islandRef.current?.contains(e.target)) return;
      dismissRef.current();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    return () => document.removeEventListener("pointerdown", onPointerDown, true);
  }, [active, backdropRef, islandRef]);
}
