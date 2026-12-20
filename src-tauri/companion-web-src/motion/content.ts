import { DUR } from "./tokens";

const OUT_EASE = [0.16, 1, 0.3, 1] as const;
// Past this many rows the stagger stops growing, so a long list never waits on its tail.
const STAGGER_CAP = 6;

/** Rows that replace a skeleton fade in one after another, 25 ms apart, so even the sixth row starts within 150 ms. */
export function staggerDelay(index: number) {
  return Math.min(index, STAGGER_CAP) * DUR.rowStagger;
}

/** Content arriving where a skeleton or nothing stood: a short rise and fade. */
export const enterUp = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 } } as const;

/** The crossfade from skeleton to content, optionally waiting for its place in a list. */
export function contentFade(delay = 0) {
  return { duration: DUR.skeletonFade, ease: OUT_EASE, delay } as const;
}

/** Whole page content that arrives at once (a hero, a header). */
export const CONTENT_ENTER = { duration: DUR.pushSettle - DUR.fadeIn, ease: OUT_EASE } as const;
