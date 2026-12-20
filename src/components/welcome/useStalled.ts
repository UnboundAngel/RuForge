import { useEffect, useState } from "react";

/** True once `signature` has not changed for `ms` while `active`; any change or going inactive clears it. */
export function useStalled(active: boolean, signature: string, ms: number): boolean {
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    setStalled(false);
    if (!active) return;
    const timer = window.setTimeout(() => setStalled(true), ms);
    return () => window.clearTimeout(timer);
  }, [active, signature, ms]);
  return stalled;
}
