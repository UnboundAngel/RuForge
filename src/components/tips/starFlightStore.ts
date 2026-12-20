import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { useRuforgeStore } from "@/store/ruforgeStore";

export type Point = { x: number; y: number };
export type Flight = { demo: boolean; id: number; from: Point | null };

export const useStarFlight = keepAcrossHmr(import.meta.hot, () => create<{ flight: Flight | null }>(() => ({ flight: null })));

/**
 * The welcome's last beat, drawn from the element it starts on. Asks once: a real run that already answered the
 * star ask flies nothing, and a second click while one is in the air is ignored.
 */
export function launchStarFlight(demo: boolean, from?: Element | null) {
  if (useStarFlight.getState().flight) return;
  if (!demo && useRuforgeStore.getState().settings.githubStarAsked === true) return;
  const r = from?.getBoundingClientRect();
  useStarFlight.setState({
    flight: { demo, id: Date.now(), from: r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null },
  });
}
