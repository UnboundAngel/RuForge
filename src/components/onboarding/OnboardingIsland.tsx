import {
  AnimatePresence,
  motion,
  useAnimationControls,
  useReducedMotion,
} from "motion/react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Check } from "@/components/icons/blade/icons";
import { createPortal } from "react-dom";

import { mainWindowPortalRoot } from "@/lib/mainWindowFrame";
import { ONBOARDING_ACTIONS } from "@/lib/onboardingActions";
import type { OnboardingGuidePhase, OnboardingIslandStep } from "@/lib/onboardingSteps";
import {
  endOnboardingMock,
  startOnboardingMock,
} from "@/lib/onboardingMock";
import {
  setOnboardingIslandOccupied,
  subscribeOnboardingModeSwap,
} from "@/lib/onboardingRadialBridge";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { noteAltTipCelebrated } from "@/lib/starterProgress";
import { CelebrateBurst } from "./CelebrateBurst";
import { checklistCardHeight } from "./guideCardHeight";
import type { CompactGuideInfo } from "./CompactHint";
import { OnboardingMediaLightbox } from "./ExpandedDemo";
import { IslandProgressShell } from "./IslandProgressShell";
import { ISLAND_SPRING, SHRINK_EASE } from "./islandShared";
import { OnboardingDismissButton, OnboardingIslandContent } from "./OnboardingIslandContent";
import {
  onboardingAriaLabel,
  onboardingContentKey,
  onboardingIslandDims,
  type IslandPhase,
  type TapStage,
} from "./onboardingIslandLayout";
import { useAltHoldProgress } from "./useAltHoldProgress";
import { useConditionLevel } from "./useConditionLevel";
import { useIdleNudge } from "./useIdleNudge";
import { useIslandHold } from "./useIslandHold";
import { useOnboardingConditionWatchers } from "./useOnboardingConditionWatchers";
import { useOnboardingGuideFlow } from "./useOnboardingGuideFlow";
import { useOnboardingPhaseTimers } from "./useOnboardingPhaseTimers";
import { useOutsideCollapse } from "./useOutsideCollapse";

const COLLAPSE_BEFORE_CELEBRATE_MS = 360;

/** The alt-hold variant is the Alt tip; Music chapter 2 draws in after its celebration. */
function celebrateHandler(variant: string | undefined): (() => void) | undefined {
  return variant === "tap-settings" ? undefined : noteAltTipCelebrated;
}

function guideCardHeight(
  rich: boolean,
  phases: readonly OnboardingGuidePhase[] | undefined,
  beat: OnboardingGuidePhase | null | undefined,
): number | null {
  return rich && phases ? checklistCardHeight(phases.some((p) => p.clip), beat) : null;
}

type OnboardingIslandProps =OnboardingIslandStep & {
  onDismiss: () => void;
  /** Persist the step as done: its `doneWhen` turned true or the user dismissed it. */
  onDone?: () => void;
};

export function OnboardingIsland({
  compactPurpose,
  compactFollowUp,
  compactVariant = "alt-hold",
  expandedCaption,
  mediaSrc,
  mediaAlt,
  mediaObjectFit = "cover",
  mediaLightboxSrc,
  guidePhases,
  doneWhen,
  holdWhen,
  defaultExpanded = false,
  doneLabel,
  mockData,
  onDismiss,
  onDone,
}: OnboardingIslandProps) {
  const reducedMotion = useReducedMotion();
  const hold = useIslandHold(holdWhen, !!reducedMotion);
  const hasGuide = Boolean(guidePhases && guidePhases.length > 0);
  const isTapSettings = compactVariant === "tap-settings";
  // Steps that give their beats icons get the checklist card and the progress rewards.
  const richGuide = Boolean(guidePhases?.some((p) => p.icon));
  const introClip = !mediaSrc ? guidePhases?.[0]?.clip : undefined;
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [phase, setPhase] = useState<IslandPhase>("active");
  const [tapStage, setTapStage] = useState<TapStage>("demo");
  const [guideIndex, setGuideIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [nice, setNice] = useState(false);
  const [burstKey, setBurstKey] = useState(0);
  const [celebrateStage, setCelebrateStage] = useState<0 | 1>(0);
  const expandedRef = useRef(false);
  const defaultExpandedRef = useRef(defaultExpanded);
  const tapStageRef = useRef<TapStage>("demo");
  const guideIndexRef = useRef(0);
  const advancingRef = useRef(false);
  const niceTimerRef = useRef<number | null>(null);
  const islandRef = useRef<HTMLDivElement>(null);
  const pulse = useAnimationControls();
  expandedRef.current = expanded;
  defaultExpandedRef.current = defaultExpanded;
  tapStageRef.current = tapStage;
  guideIndexRef.current = guideIndex;

  const ringRef = useRef<SVGRectElement>(null);

  const paintProgress = useCallback((p: number) => {
    const el = ringRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, p));
    el.style.transition = clamped === 0 ? "none" : "stroke-dashoffset 80ms linear";
    el.style.strokeDashoffset = String(1 - clamped);
  }, []);

  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (!mockData) return;
    // The debug preview queues a force before the island mounts; start picks it up by default.
    startOnboardingMock(mockData);
    return () => endOnboardingMock();
  }, [mockData]);

  useEffect(
    () => () => {
      if (niceTimerRef.current) window.clearTimeout(niceTimerRef.current);
    },
    [],
  );

  const { beginCelebrate, enterGuideAt, advanceGuide } = useOnboardingGuideFlow({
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
    onCelebrate: celebrateHandler(compactVariant),
  });

  const dismissTip = useCallback(() => {
    if (phase !== "active") return;
    setLightboxOpen(false);
    endOnboardingMock();
    onDone?.();
    setPhase("idle");
  }, [phase, onDone]);

  const continueFromDemo = useCallback(() => {
    if (phase !== "active") return;
    if (tapStageRef.current !== "demo") return;
    if (lightboxOpen) {
      setLightboxOpen(false);
      return;
    }
    if (hasGuide) {
      enterGuideAt(0);
      return;
    }
    beginCelebrate();
  }, [phase, lightboxOpen, hasGuide, enterGuideAt, beginCelebrate]);

  useEffect(() => {
    setOnboardingIslandOccupied(phase !== "idle");
    return () => setOnboardingIslandOccupied(false);
  }, [phase]);

  const { holdComplete } = useAltHoldProgress(
    paintProgress,
    undefined,
    isTapSettings ? "tap-settings" : 0,
  );

  useEffect(() => {
    if (phase !== "active") return;
    if (isTapSettings) return;
    return subscribeOnboardingModeSwap(() => {
      if (expandedRef.current && !defaultExpandedRef.current) {
        setExpanded(false);
        window.setTimeout(beginCelebrate, COLLAPSE_BEFORE_CELEBRATE_MS);
        return;
      }
      beginCelebrate();
    });
  }, [phase, beginCelebrate, isTapSettings]);

  const currentGuide =
    tapStage === "guide" && guidePhases ? guidePhases[guideIndex] : null;

  useOnboardingConditionWatchers({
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
  });

  const guiding = phase === "active" && tapStage === "guide";
  const progressing = useConditionLevel(currentGuide?.progressWhen, guiding);

  useIdleNudge({
    enabled: guiding && richGuide && !expanded && !nice,
    phaseKey: `guide-${guideIndex}`,
    resetSignal: progressing,
    onPulse: () => {
      if (reducedMotion) return;
      void pulse.start({
        scale: [1, 1.06, 1],
        transition: { duration: 0.5, ease: OVERLAY_EASE },
      });
    },
    onExpand: () => setExpanded(true),
  });

  const dims = onboardingIslandDims(
    phase,
    celebrateStage,
    expanded,
    isTapSettings,
    tapStage,
    guideCardHeight(richGuide, guidePhases, currentGuide),
  );

  const showProgress =
    phase === "active" && !expanded && !holdComplete && !isTapSettings;

  const collapse = useCallback(() => {
    if (phase !== "active") return;
    if (lightboxOpen) {
      setLightboxOpen(false);
      return;
    }
    if (isTapSettings && tapStage === "demo") {
      continueFromDemo();
      return;
    }
    setExpanded(false);
  }, [phase, lightboxOpen, isTapSettings, tapStage, continueFromDemo]);

  // The press still reaches the app, so clicking the target collapses the card and acts at once.
  useOutsideCollapse(expanded && phase === "active" && !lightboxOpen, islandRef, collapse);

  useOnboardingPhaseTimers({ phase, celebrateStage, doneLabel, setCelebrateStage, setPhase, onDismissRef });

  useEffect(() => {
    if (!expanded || phase !== "active") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isTapSettings && tapStage === "demo") continueFromDemo();
        else setExpanded(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded, phase, isTapSettings, tapStage, continueFromDemo]);

  const handleShellClick = () => {
    if (phase !== "active") return;
    if (lightboxOpen) return;
    if (isTapSettings && tapStage === "demo") {
      continueFromDemo();
      return;
    }
    if (nice) return;
    if (currentGuide?.action) {
      ONBOARDING_ACTIONS[currentGuide.action].run();
      return;
    }
    if (expanded) {
      setExpanded(false);
      return;
    }
    setExpanded(true);
  };

  const contentKey = onboardingContentKey(phase, expanded, tapStage, richGuide, guideIndex);

  const morphing = phase === "celebrate" || phase === "idle";
  const shellTransition = morphing
    ? { duration: 0.4, ease: SHRINK_EASE }
    : ISLAND_SPRING;

  const lightboxUrl = mediaLightboxSrc ?? undefined;
  const guideLabel =
    tapStage === "guide" && currentGuide ? currentGuide.compact : null;

  const guideInfo: CompactGuideInfo | null =
    currentGuide && guidePhases
      ? {
          label: nice
            ? "Nice"
            : progressing && currentGuide.progressHint
              ? currentGuide.progressHint
              : currentGuide.compact,
          Icon: nice ? Check : undefined,
          phases: guidePhases,
          index: guideIndex,
        }
      : null;

  return createPortal(
    <>
      <AnimatePresence>
        {lightboxOpen && lightboxUrl ? (
          <OnboardingMediaLightbox
            key="onboarding-media-lightbox"
            src={lightboxUrl}
            alt={mediaAlt ?? ""}
            onClose={() => setLightboxOpen(false)}
          />
        ) : null}
      </AnimatePresence>

      <motion.div
        className="pointer-events-none fixed top-0 left-1/2 z-[110] flex w-full max-w-lg -translate-x-1/2 justify-center overflow-visible pt-[3px]"
        style={{ WebkitAppRegion: "no-drag" } as CSSProperties}
        initial={false}
        {...hold}
      >
        <motion.div
          ref={islandRef}
          data-onboarding-island=""
          initial={false}
          animate={dims}
          transition={shellTransition}
          style={{ originY: 0, WebkitAppRegion: "no-drag" } as CSSProperties}
          className={`pointer-events-auto relative overflow-visible ${expanded && phase === "active" ? "shadow-2xl" : ""}`}
        >
          {phase === "celebrate" ? <CelebrateBurst /> : null}
          {burstKey > 0 && phase === "active" ? (
            <CelebrateBurst key={burstKey} count={9} spread={0.55} />
          ) : null}
          <motion.div animate={pulse} className="h-full w-full">
            <IslandProgressShell
              ringRef={ringRef}
              borderRadius={dims.borderRadius}
              width={dims.width}
              height={dims.height}
              showProgress={showProgress}
              onClick={handleShellClick}
              ariaExpanded={expanded}
              ariaLabel={onboardingAriaLabel({
                phase,
                isTapSettings,
                tapStage,
                expanded,
                holdComplete,
                compactPurpose,
                compactFollowUp,
                expandedCaption: currentGuide?.expandedCaption,
                guideLabel,
              })}
              interactive={phase === "active"}
              className="h-full w-full"
            >
              <div className="relative h-full w-full" style={{ minHeight: dims.height - 4 }}>
                <OnboardingIslandContent
                  compactPurpose={compactPurpose}
                  compactFollowUp={compactFollowUp}
                  compactVariant={compactVariant}
                  expandedCaption={expandedCaption}
                  mediaSrc={mediaSrc}
                  mediaAlt={mediaAlt}
                  mediaObjectFit={mediaObjectFit}
                  doneLabel={doneLabel}
                  contentKey={contentKey}
                  celebrateStage={celebrateStage}
                  guidePhases={guidePhases}
                  guideIndex={guideIndex}
                  currentGuide={currentGuide}
                  introClip={introClip}
                  lightboxUrl={lightboxUrl}
                  lightboxOpen={lightboxOpen}
                  isTapSettings={isTapSettings}
                  holdComplete={holdComplete}
                  guideInfo={guideInfo}
                  onContinue={continueFromDemo}
                  onOpenLightbox={() => setLightboxOpen(true)}
                />
              </div>
            </IslandProgressShell>
          </motion.div>
          <OnboardingDismissButton
            show={phase === "active" && !lightboxOpen}
            label={compactPurpose}
            onDismiss={dismissTip}
          />
        </motion.div>
      </motion.div>
    </>,
    mainWindowPortalRoot(),
  );
}
