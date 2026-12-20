import { useEffect, useState } from "react";

/** A counter that bumps every `ms`, for views whose "x ago" labels or rolling windows drift with the clock. */
export function useIntervalTick(ms: number): number {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), ms);
    return () => window.clearInterval(id);
  }, [ms]);
  return tick;
}
