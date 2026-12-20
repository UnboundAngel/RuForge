import { isOnboardingConditionMet } from "@/lib/onboardingConditions";
import {
  onboardingReplayActive,
  resolveOnboardingSteps,
  type OnboardingStep,
} from "@/lib/onboardingSteps";
import { readOnboardingLastSeenVersion } from "@/lib/onboardingStorage";
import {
  ALT_TIP_GRACE_MS,
  currentSessionIndex,
  islandTipAllowed,
  isStarterDone,
  msSinceSessionStart,
  welcomeRanThisSession,
} from "@/lib/starterProgress";

const ALT_STEP_ID = "alt-radial";

/** First step whose trigger holds and that the first-sessions tip budget lets through; a replay skips the budget. */
export function nextOfferableStep(pending: readonly OnboardingStep[]): OnboardingStep | undefined {
  const replay = onboardingReplayActive();
  const welcomeRan = welcomeRanThisSession();
  return pending.find(
    (s) =>
      (!s.showWhen || isOnboardingConditionMet(s.showWhen)) &&
      !(s.holdWhen && isOnboardingConditionMet(s.holdWhen)) &&
      (replay || ((!welcomeRan || s.id === ALT_STEP_ID) && islandTipAllowed(s.id))),
  );
}

/** Time until the Alt tip's grace ends in session one; 0 when nothing waits on it. */
export function altGraceRemainingMs(pending: readonly OnboardingStep[]): number {
  if (!pending.some((s) => s.id === ALT_STEP_ID)) return 0;
  if (currentSessionIndex() !== 1 || isStarterDone("first-download")) return 0;
  return Math.max(0, ALT_TIP_GRACE_MS - msSinceSessionStart());
}

export function resolveActiveOnboardingSteps(): OnboardingStep[] {
  return resolveOnboardingSteps(readOnboardingLastSeenVersion(), onboardingReplayActive());
}
