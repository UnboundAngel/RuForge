import { useEffect, useRef } from "react";
import type { UpdaterPhase } from "@/components/UpdaterLayers";
import type { UpdateCheckResult } from "@/updaterCheck";

const RECHECK_MS = 60 * 60 * 1000;
const RETRY_MS = 5 * 60 * 1000;
const STALE_ON_FOCUS_MS = 15 * 60 * 1000;
const BUSY_PHASES: ReadonlySet<UpdaterPhase> = new Set(["downloading", "installing", "failed"]);

/**
 * A single launch check missed releases: autostart runs it at login, often before the network is up,
 * and the app then sits in the tray for days. Rechecks on a timer, after a failure, when the network
 * returns and when the window comes back after a while.
 */
export function useBackgroundUpdateChecks(
  phase: UpdaterPhase,
  check: () => Promise<UpdateCheckResult["kind"]>,
) {
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const checkRef = useRef(check);
  checkRef.current = check;

  useEffect(() => {
    if (import.meta.env.DEV) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lastAttempt = 0;
    let inFlight = false;
    let disposed = false;

    const run = async () => {
      if (inFlight || disposed) return;
      clearTimeout(timer);
      // A check mid-download would flip the phase back to "available" under the progress overlay.
      if (BUSY_PHASES.has(phaseRef.current)) {
        timer = setTimeout(run, RETRY_MS);
        return;
      }
      inFlight = true;
      lastAttempt = Date.now();
      const kind = await checkRef.current().catch(() => "error" as const);
      inFlight = false;
      if (kind === "store") return;
      if (!disposed) timer = setTimeout(run, kind === "error" ? RETRY_MS : RECHECK_MS);
    };
    const runIfStale = () => {
      if (Date.now() - lastAttempt > STALE_ON_FOCUS_MS) void run();
    };
    const runNow = () => void run();

    runNow();
    window.addEventListener("online", runNow);
    window.addEventListener("focus", runIfStale);
    return () => {
      disposed = true;
      clearTimeout(timer);
      window.removeEventListener("online", runNow);
      window.removeEventListener("focus", runIfStale);
    };
  }, []);
}
