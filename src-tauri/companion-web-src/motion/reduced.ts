import { useReducedMotion } from "motion/react";
import { DUR } from "./tokens";

/**
 * MotionConfig's reducedMotion only reaches declarative animations. Imperative `animate()`
 * calls and drag settles have to ask for themselves, so they all go through this.
 */
export function useReduced(): boolean {
  return useReducedMotion() ?? false;
}

/** What every movement turns into under reduced motion: a short crossfade in place. */
export const REDUCED_FADE = { duration: DUR.fadeIn, ease: "linear" } as const;

export const INSTANT = { duration: 0 } as const;
