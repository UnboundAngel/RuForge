import { useEffect, type RefObject } from "react";

import { subscribeOnboardingConditions } from "@/lib/onboardingConditions";
import type { OnboardingGuideCompleteWhen, OnboardingGuidePhase } from "@/lib/onboardingSteps";
import { conditionMet, type IslandPhase, type TapStage } from "./onboardingIslandLayout";

type Args = {
  phase: IslandPhase;
  isTapSettings: boolean;
  tapStage: TapStage;
  guideIndex: number;
  guidePhases: readonly OnboardingGuidePhase[] | undefined;
  doneWhen: OnboardingGuideCompleteWhen | undefined;
  onDone: (() => void) | undefined;
  advanceGuide: (from?: number) => void;
  beginCelebrate: () => void;
  advancingRef: RefObject<boolean>;
  tapStageRef: RefObject<TapStage>;
  guideIndexRef: RefObject<number>;
};

/** Watches the shared onboarding conditions: advances guide beats and finishes the step. */
export function useOnboardingConditionWatchers({
  phase,
  isTapSettings,
  tapStage,
  guideIndex,
  guidePhases,
  doneWhen,
  onDone,
  advanceGuide,
  beginCelebrate,
  advancingRef,
  tapStageRef,
  guideIndexRef,
}: Args) {
  // Rising-edge only: off→on (or not-on-general → on-general). Survives
  // "already enabled, toggle off, toggle on" during the Discord beat.
  // A later phase finishing first (reply pasted without Copy prompt) jumps past it.
  useEffect(() => {
    if (phase !== "active") return;
    if (!isTapSettings) return;
    if (tapStage !== "guide" || !guidePhases?.length) return;

    const phaseIndex = guideIndex;
    const ahead = guidePhases.slice(phaseIndex);
    const prevMet = ahead.map((p) => conditionMet(p.completeWhen));

    return subscribeOnboardingConditions(() => {
      if (advancingRef.current) return;
      if (tapStageRef.current !== "guide") return;
      if (guideIndexRef.current !== phaseIndex) return;
      let furthest = -1;
      ahead.forEach((p, i) => {
        const met = conditionMet(p.completeWhen);
        if (met && !prevMet[i]) furthest = i;
        prevMet[i] = met;
      });
      if (furthest >= 0) advanceGuide(phaseIndex + furthest + 1);
    });
  }, [phase, isTapSettings, tapStage, guideIndex, guidePhases, advanceGuide, advancingRef, tapStageRef, guideIndexRef]);

  useEffect(() => {
    if (phase !== "active" || !doneWhen) return;
    let prevMet = conditionMet(doneWhen);
    return subscribeOnboardingConditions(() => {
      const met = conditionMet(doneWhen);
      const rose = met && !prevMet;
      prevMet = met;
      if (!rose) return;
      onDone?.();
      const guiding = tapStageRef.current === "guide" && guidePhases?.[guideIndexRef.current];
      // The guide's own watcher advances when this phase waits on the same condition.
      if (guiding && guiding.completeWhen === doneWhen) return;
      beginCelebrate();
    });
  }, [phase, doneWhen, onDone, guidePhases, beginCelebrate, tapStageRef, guideIndexRef]);
}
