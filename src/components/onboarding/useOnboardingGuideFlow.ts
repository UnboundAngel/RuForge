import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { useAnimationControls } from "motion/react";

import type { OnboardingGuidePhase } from "@/lib/onboardingSteps";
import { endOnboardingMock } from "@/lib/onboardingMock";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { nextGuideIndex, type IslandPhase, type TapStage } from "./onboardingIslandLayout";

const NICE_MS = 700;

type GuideFlowInput = {
  guidePhases: readonly OnboardingGuidePhase[] | undefined;
  richGuide: boolean;
  reducedMotion: boolean | null;
  pulse: ReturnType<typeof useAnimationControls>;
  advancingRef: MutableRefObject<boolean>;
  niceTimerRef: MutableRefObject<number | null>;
  expandedRef: MutableRefObject<boolean>;
  guideIndexRef: MutableRefObject<number>;
  setLightboxOpen: Dispatch<SetStateAction<boolean>>;
  setNice: Dispatch<SetStateAction<boolean>>;
  setPhase: Dispatch<SetStateAction<IslandPhase>>;
  setTapStage: Dispatch<SetStateAction<TapStage>>;
  setGuideIndex: Dispatch<SetStateAction<number>>;
  setExpanded: Dispatch<SetStateAction<boolean>>;
  setBurstKey: Dispatch<SetStateAction<number>>;
  /** Runs when the celebration starts. */
  onCelebrate?: () => void;
};

export function useOnboardingGuideFlow({
  guidePhases,
  richGuide,
  reducedMotion,
  pulse,
  advancingRef,
  niceTimerRef,
  expandedRef,
  guideIndexRef,
  setLightboxOpen,
  setNice,
  setPhase,
  setTapStage,
  setGuideIndex,
  setExpanded,
  setBurstKey,
  onCelebrate,
}: GuideFlowInput) {
  const beginCelebrate = useCallback(() => {
    setLightboxOpen(false);
    setNice(false);
    endOnboardingMock();
    setPhase("celebrate");
    onCelebrate?.();
  }, [setLightboxOpen, setNice, setPhase, onCelebrate]);

  const enterGuideAt = useCallback(
    (fromIndex: number) => {
      if (!guidePhases?.length) {
        beginCelebrate();
        return;
      }
      const next = nextGuideIndex(guidePhases, fromIndex);
      if (next >= guidePhases.length) {
        beginCelebrate();
        return;
      }
      advancingRef.current = false;
      setLightboxOpen(false);
      setTapStage("guide");
      setGuideIndex(next);
      setExpanded(true);
    },
    [guidePhases, beginCelebrate, advancingRef, setLightboxOpen, setTapStage, setGuideIndex, setExpanded],
  );

  const rewardPhase = useCallback(
    (wasExpanded: boolean) => {
      setBurstKey((k) => k + 1);
      if (!reducedMotion) {
        void pulse.start({
          scale: [1, 1.06, 1],
          transition: { duration: 0.4, ease: OVERLAY_EASE },
        });
      }
      if (wasExpanded) {
        setExpanded(true);
        return;
      }
      // Collapsed: let "Nice" land on the pill before the next beat opens.
      setNice(true);
      niceTimerRef.current = window.setTimeout(() => {
        niceTimerRef.current = null;
        setNice(false);
        setExpanded(true);
      }, NICE_MS);
    },
    [pulse, reducedMotion, niceTimerRef, setBurstKey, setNice, setExpanded],
  );

  const advanceGuide = useCallback((from?: number) => {
    if (advancingRef.current) return;
    if (!guidePhases?.length) {
      beginCelebrate();
      return;
    }
    advancingRef.current = true;
    const next = nextGuideIndex(guidePhases, from ?? guideIndexRef.current + 1);
    if (next >= guidePhases.length) {
      // Morph straight into celebrate. Do not flash compact first.
      beginCelebrate();
      advancingRef.current = false;
      return;
    }
    const wasExpanded = expandedRef.current;
    setGuideIndex(next);
    if (richGuide) rewardPhase(wasExpanded);
    else setExpanded(true);
    window.setTimeout(() => {
      advancingRef.current = false;
    }, 80);
  }, [guidePhases, beginCelebrate, richGuide, rewardPhase, advancingRef, guideIndexRef, expandedRef, setGuideIndex, setExpanded]);

  return { beginCelebrate, enterGuideAt, advanceGuide };
}
