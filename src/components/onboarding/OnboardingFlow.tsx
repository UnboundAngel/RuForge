import { useCallback, useEffect, useState } from "react";

import {
  isOnboardingConditionMet,
  subscribeOnboardingConditions,
} from "@/lib/onboardingConditions";
import {
  markOnboardingStepFinished,
  setOnboardingReplay,
  type OnboardingStep,
} from "@/lib/onboardingSteps";
import { noteIslandTipShown } from "@/lib/starterProgress";
import { OnboardingIsland } from "./OnboardingIsland";
import { altGraceRemainingMs, nextOfferableStep, resolveActiveOnboardingSteps } from "./onboardingFlowLogic";

type OnboardingFlowProps = {
  onComplete: () => void;
};

export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [pending, setPending] = useState<OnboardingStep[]>(resolveActiveOnboardingSteps);
  const [currentId, setCurrentId] = useState<string | null>(null);

  useEffect(() => {
    if (pending.length === 0) {
      setOnboardingReplay(false);
      onComplete();
      return;
    }
    if (currentId) return;

    const pick = (): boolean => {
      const alreadyDone = pending.filter(
        (s) => s.doneWhen && isOnboardingConditionMet(s.doneWhen),
      );
      if (alreadyDone.length > 0) {
        for (const s of alreadyDone) markOnboardingStepFinished(s.id);
        setPending((list) => list.filter((s) => !alreadyDone.includes(s)));
        return true;
      }
      const next = nextOfferableStep(pending);
      if (!next) return false;
      noteIslandTipShown();
      setCurrentId(next.id);
      return true;
    };

    if (pick()) return;
    let picked = false;
    const recheck = () => {
      if (!picked) picked = pick();
    };
    const unsubscribe = subscribeOnboardingConditions(recheck);
    // The Alt grace period ends without any store change, so wake up when it does.
    const wait = altGraceRemainingMs(pending);
    const timer = wait > 0 ? window.setTimeout(recheck, wait + 50) : undefined;
    return () => {
      unsubscribe();
      window.clearTimeout(timer);
    };
  }, [pending, currentId, onComplete]);

  const current = currentId ? pending.find((s) => s.id === currentId) : undefined;

  const finishCurrent = useCallback(() => {
    if (current) markOnboardingStepFinished(current.id);
  }, [current]);

  const advance = useCallback(() => {
    if (!current) return;
    markOnboardingStepFinished(current.id);
    setPending((list) => list.filter((s) => s.id !== current.id));
    setCurrentId(null);
  }, [current]);

  if (!current) return null;

  return (
    <OnboardingIsland
      key={current.id}
      {...current}
      onDismiss={advance}
      onDone={finishCurrent}
    />
  );
}
