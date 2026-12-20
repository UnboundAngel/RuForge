import { useCallback, useEffect, useRef, useState } from "react";
import type { SkipFlashState } from "./PlayerSkipFlash";

const SKIP_FLASH_MS = 600;

/** Repeated presses on the same side within the window add up (+15s, +30s...), like YouTube. */
export function useSkipFlash() {
  const [flash, setFlash] = useState<SkipFlashState | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showSkip = useCallback((seconds: number) => {
    const side = seconds > 0 ? "right" : "left";
    setFlash((prev) =>
      prev && prev.side === side
        ? { side, amount: prev.amount + Math.abs(seconds), id: prev.id }
        : { side, amount: Math.abs(seconds), id: Date.now() },
    );
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setFlash(null), SKIP_FLASH_MS);
  }, []);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  return { flash, showSkip };
}
