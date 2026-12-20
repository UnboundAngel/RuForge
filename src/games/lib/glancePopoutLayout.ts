import {
  DEFAULT_GLANCE_POPOUT_LAYOUT,
  layoutWindowRect,
  nearestCorner,
  normalizeGlanceLayout,
  pickTargetMonitor,
  type GlanceLayout,
  type Rect,
} from "./games";

export const GLANCE_POPOUT_STRIP_PX = 28;

export const GLANCE_POPOUT_OPACITY_STEPS = [1, 0.85, 0.7, 0.55, 0.4] as const;

export function nextGlancePopoutOpacity(current: number): number {
  const i = GLANCE_POPOUT_OPACITY_STEPS.findIndex((s) => Math.abs(s - current) < 0.02);
  const idx = i < 0 ? 0 : (i + 1) % GLANCE_POPOUT_OPACITY_STEPS.length;
  return GLANCE_POPOUT_OPACITY_STEPS[idx]!;
}

/** True while a detected, enabled game owns the foreground (same signal auto-ghost uses). */
export function shouldRegisterPinnedGlanceHotkey(opts: {
  gameDetectionEnabled: boolean;
  focused: boolean;
  gameId: string | null;
  gameEnabled: boolean;
}): boolean {
  return (
    opts.gameDetectionEnabled &&
    opts.focused &&
    typeof opts.gameId === "string" &&
    opts.gameId.length > 0 &&
    opts.gameEnabled
  );
}

export function resolveGlancePopoutLayout(saved: unknown): GlanceLayout {
  return normalizeGlanceLayout(saved) ?? { ...DEFAULT_GLANCE_POPOUT_LAYOUT };
}

type MonitorLike = {
  position: { x: number; y: number };
  size: { width: number; height: number };
  scaleFactor: number;
};

/**
 * Physical window rect on the game's monitor (or fallback). Never opens on a missing saved monitor.
 */
export function glancePopoutWindowRect(
  layout: GlanceLayout,
  monitors: readonly MonitorLike[],
  gameMonitor: Rect | null,
  fallback: MonitorLike | null,
): { rect: Rect; scale: number } | null {
  const { target } = pickTargetMonitor(monitors, gameMonitor, fallback);
  if (!target) return null;
  const monitor: Rect = {
    x: target.position.x,
    y: target.position.y,
    width: target.size.width,
    height: target.size.height,
  };
  return {
    rect: layoutWindowRect(layout, monitor, target.scaleFactor),
    scale: target.scaleFactor,
  };
}

export function glanceLayoutFromWindow(
  outer: Rect,
  inner: { width: number; height: number },
  monitor: Rect,
  scale: number,
  opacity: number,
): GlanceLayout {
  const corner = nearestCorner(outer, monitor);
  return {
    corner,
    x: Math.round((outer.x - monitor.x) / scale),
    y: Math.round((outer.y - monitor.y) / scale),
    width: Math.round(inner.width / scale),
    height: Math.round(inner.height / scale),
    opacity,
  };
}
