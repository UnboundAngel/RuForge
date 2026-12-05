import { useSyncExternalStore } from "react";

/**
 * Session-only Debugging switch that shows every achievement card back's note, locked or not, so the
 * notes can be read without collecting the tiers. Not persisted on purpose and touches no stats.
 */

let on = false;
const listeners = new Set<() => void>();

export function setCardNotesPreview(next: boolean): void {
  if (next === on) return;
  on = next;
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useCardNotesPreview = () => useSyncExternalStore(subscribe, () => on);
