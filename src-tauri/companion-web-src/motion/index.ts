/**
 * The companion's one motion module. Every screen imports its timings, springs and gesture
 * helpers from here, so the phone moves like Claude's mobile app in one place.
 */
export * from "./tokens";
export { useReduced } from "./reduced";
export { shouldDismiss } from "./swipe";
export { markPageOrigin, zoomFromOrigin, pushedPageMotion } from "./zoom";
export { useTaskCard } from "./taskCard";
export { useDetentSheet } from "./sheet";
export { useStaggerMenu } from "./menu";
export { staggerDelay, enterUp, contentFade, CONTENT_ENTER } from "./content";
export { useTabPager, usePagerX } from "./tabPager";
export { useSwipeOpen, useOpenDrive } from "./swipeOpen";
