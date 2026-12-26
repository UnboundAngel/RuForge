import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { IconType } from "@/components/icons/blade/icons";

import type { OnboardingGuidePhase } from "@/lib/onboardingSteps";
import { exitTransition, motionDuration, overlayFadeTransition } from "@/lib/overlayMotion";

/** The current phase's icon alone; it swaps with a small rise and fade when the phase changes. */
export function GuidePhaseIcon({
  phase,
  size,
  override,
}: {
  phase: OnboardingGuidePhase;
  size: number;
  /** Replaces the phase icon (the pill shows a tick while "Nice" lands). */
  override?: IconType;
}) {
  const reduced = useReducedMotion();
  const Icon = override ?? phase.icon;
  if (!Icon) return null;
  const y = reduced ? 0 : 6;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} aria-hidden>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          key={override ? "override" : phase.id}
          initial={{ opacity: 0, y }}
          animate={{ opacity: 1, y: 0, transition: motionDuration(reduced, overlayFadeTransition) }}
          exit={{ opacity: 0, y: -y, transition: exitTransition(reduced, overlayFadeTransition) }}
          className="absolute inset-0 flex items-center justify-center"
        >
          <Icon size={size} className="text-[color:var(--accent)]" />
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
