import { useCallback, useEffect, useRef, useState } from "react";
import type { WelcomeDownload } from "./useWelcomeDownload";
import type { DemoVideoScenario } from "./welcomeStore";

const TICK_MS = 100;
/** "ok" finishes inside the corner-card timeout; "slow" runs past it so the collapse can be watched. */
const RUN_MS: Record<DemoVideoScenario, number> = { ok: 6500, fails: 4000, slow: 16_000 };

const DEMO_VIDEO_PATH = "demo://first-download";

const IDLE: Pick<WelcomeDownload, "phase" | "percent" | "title" | "thumbnail" | "filePath"> = {
  phase: "idle",
  percent: 0,
  title: null,
  thumbnail: null,
  filePath: null,
};

/**
 * Debugging replay's stand-in for `useWelcomeDownload`: same shape, nothing is queued. It waits for the
 * faked tools like the real one waits for the real ones, then runs on a timer.
 */
export function useDemoDownload(scenario: DemoVideoScenario, toolsReady: boolean): WelcomeDownload {
  const [state, setState] = useState(IDLE);
  const [requested, setRequested] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearInterval(timer.current), []);

  useEffect(() => {
    if (!requested) return;
    if (!toolsReady) {
      setState({ ...IDLE, phase: "waiting-tools" });
      return;
    }
    const total = RUN_MS[scenario];
    const t0 = performance.now();
    timer.current = window.setInterval(() => {
      const t = Math.min(1, (performance.now() - t0) / total);
      const percent = Math.round(t * (scenario === "fails" ? 62 : 100));
      const title = "Demo video: Big Buck Bunny";
      if (t < 1) return setState({ ...IDLE, phase: "downloading", percent, title });
      window.clearInterval(timer.current);
      setState(
        scenario === "fails"
          ? { ...IDLE, phase: "failed" }
          : { ...IDLE, phase: "done", percent: 100, title, filePath: DEMO_VIDEO_PATH },
      );
    }, TICK_MS);
    return () => window.clearInterval(timer.current);
  }, [requested, toolsReady, scenario]);

  const start = useCallback(() => setRequested(true), []);
  const reset = useCallback(() => {
    window.clearInterval(timer.current);
    setRequested(false);
    setState(IDLE);
  }, []);

  return { ...state, start, retry: start, reset };
}
