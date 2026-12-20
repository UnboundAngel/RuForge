import type { IslandNotificationsSize } from "./IslandNotificationsContent";

const WIDTH = 400;
const MAX_HEIGHT = 560;
const MIN_HEIGHT = 120;
const VIEWPORT_CLEARANCE = 72;

export function maxHeight(): number {
  const viewport = typeof window === "undefined" ? MAX_HEIGHT : window.innerHeight - VIEWPORT_CLEARANCE;
  return Math.max(MIN_HEIGHT, Math.min(MAX_HEIGHT, viewport));
}

export function islandNotificationsDims(measured: IslandNotificationsSize | null) {
  const height = Math.max(MIN_HEIGHT, Math.min(maxHeight(), measured?.height ?? 220));
  return { width: WIDTH, height, borderRadius: 24 };
}

/**
 * A creator card eases its own height open and closed, so the shell takes each frame's height as is.
 * Springing toward a target that moves every frame lagged behind the card, then carried its speed
 * past the final height and bounced back. One-off jumps (a tab swap, Earlier) still spring.
 */
export function islandShellTransition<T extends object>(spring: T, state: string, size: IslandNotificationsSize | null) {
  return state === "notifications" && size?.tracking ? { ...spring, height: { duration: 0 } } : spring;
}
