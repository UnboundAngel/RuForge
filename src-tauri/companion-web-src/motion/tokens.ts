export { pageTransition } from "../../../src/lib/overlayMotion";

// UIKit's deceleration curve: most of the travel lands early, then a long soft settle.
export const IOS_EASE = [0.32, 0.72, 0, 1] as const;
const OUT_EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Seconds, measured frame by frame off the Claude mobile app at 60 fps, so each is within 17 ms.
 * Where a motion has a fast part and a long settle, the pair is `x` and `xSettle`.
 */
export const DUR = {
  zoomOpen: 0.25,
  zoomOpenSettle: 0.36,
  zoomClose: 0.2,
  push: 0.2,
  pushSettle: 0.33,
  pop: 0.27,
  sheetFull: 0.37,
  sheetMedium: 0.27,
  sheetShort: 0.17,
  detentSettle: 0.15,
  fling: 0.1,
  fadeOut: 0.07,
  fadeIn: 0.12,
  skeletonFade: 0.13,
  rowStagger: 0.025,
  selection: 0.085,
  menuDim: 0.08,
  menuOpen: 0.22,
  menuClose: 0.15,
  menuItemGap: 0.018,
  popMenu: 0.1,
} as const;

export const PRESS_SPRING = { type: "spring", stiffness: 300, damping: 15 } as const;
export const PUSH_TRANSITION = { type: "tween", duration: DUR.pushSettle, ease: IOS_EASE } as const;
export const POP_TRANSITION = { type: "tween", duration: DUR.pop, ease: IOS_EASE } as const;
export const DOCK_TRANSITION = { type: "tween", duration: 0.36, ease: IOS_EASE } as const;
/** A row sliding to its new place after a sort or a swipe-removal. */
export const GLIDE = { layout: { type: "tween", duration: 0.24, ease: IOS_EASE } } as const;
export const FADE_IN = { duration: DUR.fadeIn, ease: OUT_EASE } as const;
export const FADE_OUT = { duration: DUR.fadeOut, ease: OUT_EASE } as const;
export const SELECTION_FADE = { duration: DUR.selection, ease: OUT_EASE } as const;

/** Sheets never overshoot: zero bounce, sized so the visible travel matches the capture. */
export function sheetSpring(visualDuration: number, velocity = 0) {
  return { type: "spring", bounce: 0, visualDuration, velocity } as const;
}

export const SHEET_DURATION = DUR.sheetFull;
export const SHEET_TRANSITION = sheetSpring(SHEET_DURATION);

/** Anything a finger lets go of settles from the finger's own speed instead of starting from rest. */
export function releaseSpring(velocity: number, visualDuration: number = DUR.detentSettle) {
  return sheetSpring(visualDuration, velocity);
}

/** CSS reads the same numbers, so stylesheet transitions stay in step with the TS ones. */
export function installMotionVars(root: HTMLElement) {
  root.style.setProperty("--m-fade-in", `${DUR.fadeIn * 1000}ms`);
  root.style.setProperty("--m-content-fade", `${DUR.skeletonFade * 1000}ms`);
  root.style.setProperty("--m-selection", `${DUR.selection * 1000}ms`);
}
