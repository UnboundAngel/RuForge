import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { exitTransition, motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";

const DIGIT = /\d/;

function charMotion(c: string, reduce: boolean | null) {
  const flip = DIGIT.test(c);
  return {
    initial: flip ? { rotateX: -90, opacity: 0 } : { opacity: 0 },
    animate: { rotateX: 0, opacity: 1, transition: motionDuration(reduce, overlayPanelTransition) },
    exit: {
      ...(flip ? { rotateX: 90 } : {}),
      opacity: 0,
      transition: exitTransition(reduce, overlayPanelTransition),
    },
  };
}

/**
 * Split-flap text, like a desk flip calendar. Slots count from the right, so "9 GB" to "10 GB" keeps the unit in
 * place, and only slots whose character changed move: digits flip over, anything else (units, "~", "+") crossfades.
 */
export function FlipText({ text }: { text: string }) {
  const reduce = useReducedMotion();
  const chars = Array.from(text);
  return (
    <span className="inline-flex whitespace-pre [perspective:400px]" aria-label={text}>
      <AnimatePresence mode="popLayout" initial={false}>
        {chars.map((c, i) => {
          const slot = chars.length - i;
          return (
            <motion.span key={slot} aria-hidden className="relative inline-block" {...charMotion(c, reduce)}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span key={c} className="inline-block origin-center" {...charMotion(c, reduce)}>
                  {c}
                </motion.span>
              </AnimatePresence>
            </motion.span>
          );
        })}
      </AnimatePresence>
    </span>
  );
}
