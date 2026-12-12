import { useEffect, type Dispatch, type SetStateAction } from "react";

/**
 * Resets a transient flag (a copied tick, hint, burst) to `empty` `ms` after it turns truthy.
 * `restartOn` restarts the clock when something else changes while the flag is still set.
 */
export function useAutoClear<T>(
  value: T,
  set: Dispatch<SetStateAction<T>>,
  empty: T,
  ms: number,
  restartOn?: unknown,
): void {
  useEffect(() => {
    if (!value) return;
    const t = window.setTimeout(() => set(empty), ms);
    return () => window.clearTimeout(t);
  }, [value, set, empty, ms, restartOn]);
}
