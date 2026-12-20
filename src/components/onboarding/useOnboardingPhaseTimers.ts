import { useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";

import type { IslandPhase } from "./onboardingIslandLayout";

const CELEBRATE_TEXT_MS = 1000;
const CELEBRATE_DONE_LABEL_MS = 1500;
const DISMISS_AFTER_IDLE_MS = 120;

type Args = {
  phase: IslandPhase;
  celebrateStage: 0 | 1;
  doneLabel: string | undefined;
  setCelebrateStage: Dispatch<SetStateAction<0 | 1>>;
  setPhase: Dispatch<SetStateAction<IslandPhase>>;
  onDismissRef: RefObject<() => void>;
};

/** Celebrate text then done label then idle, and the dismiss callback once the island has gone idle. */
export function useOnboardingPhaseTimers({
  phase,
  celebrateStage,
  doneLabel,
  setCelebrateStage,
  setPhase,
  onDismissRef,
}: Args) {
  useEffect(() => {
    if (phase !== "celebrate") return;
    const t = window.setTimeout(
      () => {
        if (doneLabel && celebrateStage === 0) setCelebrateStage(1);
        else setPhase("idle");
      },
      celebrateStage === 0 ? CELEBRATE_TEXT_MS : CELEBRATE_DONE_LABEL_MS,
    );
    return () => window.clearTimeout(t);
  }, [phase, celebrateStage, doneLabel, setCelebrateStage, setPhase]);

  useEffect(() => {
    if (phase !== "idle") return;
    const t = window.setTimeout(() => onDismissRef.current(), DISMISS_AFTER_IDLE_MS);
    return () => window.clearTimeout(t);
  }, [phase, onDismissRef]);
}
