import { exitTransition, overlayFadeTransition } from "@/lib/overlayMotion";
import type { OnboardingCondition } from "@/lib/onboardingConditions";
import { useConditionLevel } from "./useConditionLevel";

/**
 * Props for the island's outer layer while another guide owns the screen: it fades out and takes no input, but stays
 * mounted, so it comes back exactly where it was once the hold clears.
 */
export function useIslandHold(holdWhen: OnboardingCondition | undefined, reduce: boolean) {
  const held = useConditionLevel(holdWhen, true);
  return {
    inert: held,
    "aria-hidden": held || undefined,
    animate: held ? { opacity: 0, scale: 0.96, y: -6 } : { opacity: 1, scale: 1, y: 0 },
    transition: held ? exitTransition(reduce, overlayFadeTransition) : overlayFadeTransition,
  };
}
