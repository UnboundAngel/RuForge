import { useLayoutEffect } from "react";

/** Before paint: the locked shell sits below the status bar, so a late class would jump the first frame. */
export function useLockedRoot(locked: boolean): void {
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("ph-locked", locked);
    return () => root.classList.remove("ph-locked");
  }, [locked]);
}
