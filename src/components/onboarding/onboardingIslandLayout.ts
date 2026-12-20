import type { OnboardingGuideCompleteWhen, OnboardingGuidePhase } from "@/lib/onboardingSteps";
import { isOnboardingConditionMet } from "@/lib/onboardingConditions";

const ONBOARDING_ISLAND_DIMENSIONS = {
  compact: { width: 268, height: 36, borderRadius: 18 },
  idle: { width: 120, height: 36, borderRadius: 18 },
  doneLabel: { width: 196, height: 36, borderRadius: 18 },
  expanded: { width: 350, height: 292, borderRadius: 40 },
  guide: { width: 350, height: 148, borderRadius: 40 },
};

export type IslandPhase = "active" | "celebrate" | "idle";
export type TapStage = "demo" | "guide";

export function conditionMet(condition: OnboardingGuideCompleteWhen | undefined): boolean {
  return condition ? isOnboardingConditionMet(condition) : false;
}

export function nextGuideIndex(phases: readonly OnboardingGuidePhase[], fromIndex: number): number {
  let i = fromIndex;
  while (i < phases.length && conditionMet(phases[i]?.skipWhen)) i += 1;
  return i;
}

export function onboardingIslandDims(
  phase: IslandPhase,
  celebrateStage: 0 | 1,
  expanded: boolean,
  isTapSettings: boolean,
  tapStage: TapStage,
  /** Checklist card height for the current beat; null for a guide without the card. */
  guideCardHeight: number | null,
) {
  const guideCardDims =
    guideCardHeight === null
      ? ONBOARDING_ISLAND_DIMENSIONS.guide
      : { ...ONBOARDING_ISLAND_DIMENSIONS.guide, height: guideCardHeight };

  return phase === "celebrate" || phase === "idle"
    ? phase === "celebrate" && celebrateStage === 1
      ? ONBOARDING_ISLAND_DIMENSIONS.doneLabel
      : ONBOARDING_ISLAND_DIMENSIONS.idle
    : expanded
      ? isTapSettings && tapStage === "guide"
        ? guideCardDims
        : isTapSettings
          ? ONBOARDING_ISLAND_DIMENSIONS.expanded
          : { ...ONBOARDING_ISLAND_DIMENSIONS.expanded, height: 268 }
      : isTapSettings
        ? { ...ONBOARDING_ISLAND_DIMENSIONS.compact, width: 292 }
        : ONBOARDING_ISLAND_DIMENSIONS.compact;
}

export function onboardingAriaLabel(s: {
  phase: IslandPhase;
  isTapSettings: boolean;
  tapStage: TapStage;
  expanded: boolean;
  holdComplete: boolean;
  compactPurpose: string;
  compactFollowUp: string;
  expandedCaption: string | undefined;
  guideLabel: string | null;
}): string {
  return s.phase === "celebrate"
    ? "Onboarding step complete"
    : s.isTapSettings && s.tapStage === "demo"
      ? `${s.compactPurpose}, click to continue`
      : s.expanded
        ? s.expandedCaption ?? "Onboarding hint expanded"
        : s.guideLabel
          ? s.guideLabel
          : s.holdComplete
            ? `Click RuForge icon ${s.compactFollowUp}`
            : `${s.compactPurpose}, hold Alt`;
}

export function onboardingContentKey(
  phase: IslandPhase,
  expanded: boolean,
  tapStage: TapStage,
  richGuide: boolean,
  guideIndex: number,
): string {
  return phase === "celebrate"
    ? "celebrate"
    : phase === "idle"
      ? "idle"
      : expanded
        ? tapStage === "guide"
          ? richGuide
            ? "guide-card"
            : `guide-${guideIndex}`
          : "expanded"
        : "compact";
}
