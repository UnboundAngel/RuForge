import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { IconType } from "@/components/icons/blade/icons";

import type { OnboardingGuidePhase } from "@/lib/onboardingSteps";
import { GuidePhaseIcon } from "./GuidePhaseIcon";
import { SHRINK_EASE } from "./islandShared";

/** The current phase icon, then one line of text that cross-fades. */
export function CompactGuidePill({
  Icon,
  label,
  phases,
  index,
}: {
  Icon?: IconType;
  label: string;
  phases: readonly OnboardingGuidePhase[];
  index: number;
}) {
  const reduced = useReducedMotion();
  const fade = reduced ? { duration: 0 } : { duration: 0.18, ease: SHRINK_EASE };
  return (
    <div className="flex h-full w-full items-center justify-center gap-2">
      {phases[index] ? <GuidePhaseIcon phase={phases[index]} size={16} override={Icon} /> : null}
      <div className="relative flex h-full min-w-0 items-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={label}
            initial={{ opacity: 0, y: reduced ? 0 : 6 }}
            animate={{ opacity: 1, y: 0, transition: fade }}
            exit={{ opacity: 0, y: reduced ? 0 : -6, transition: fade }}
            className="max-w-[150px] truncate whitespace-nowrap text-[12px] font-semibold tracking-tight text-stone-100"
          >
            {label}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}
