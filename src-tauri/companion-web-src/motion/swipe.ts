import { DUR, releaseSpring } from "./tokens";

const SHEET_CLOSE_FRACTION = 0.3;
const SHEET_CLOSE_VELOCITY = 600;

/**
 * Whether a released swipe dismisses: far enough, or flicked hard enough the right way.
 * `threshold` is px, or a fraction of `size` when below 1.
 */
export function shouldDismiss(offset: number, velocity: number, size: number, threshold = SHEET_CLOSE_FRACTION): boolean {
  const limit = threshold < 1 ? size * threshold : threshold;
  return offset > limit || velocity > SHEET_CLOSE_VELOCITY;
}

/** A flicked-away surface leaves in about 100 ms, carrying the finger's speed. */
export function flingTransition(velocity: number) {
  return releaseSpring(velocity, DUR.fling);
}
