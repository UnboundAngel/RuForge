export const GAME_OVERLAY_LAYOUT_KEY = "ruforge-game-overlay-layout";

export const OVERLAY_WIDGET_IDS = [
  "nowPlaying",
  "downloads",
  "notifications",
  "glance",
] as const;

export type OverlayWidgetId = (typeof OVERLAY_WIDGET_IDS)[number];

export type OverlayWidgetLayout = {
  x: number;
  y: number;
  width: number;
  height: number;
  pinned: boolean;
};

export type GameOverlayLayout = Record<OverlayWidgetId, OverlayWidgetLayout>;

export type ViewportSize = { width: number; height: number };

const MIN_W = 220;
const MIN_H = 120;
const MAX_W = 640;
const MAX_H = 720;
const DEFAULT_W = 300;
const DEFAULT_H = 220;

function finite(n: unknown, fallback: number): number {
  return typeof n === "number" && Number.isFinite(n) ? n : fallback;
}

/** Keep a widget fully inside the viewport after drag/resize. */
export function clampOverlayWidget(
  widget: OverlayWidgetLayout,
  viewport: ViewportSize,
): OverlayWidgetLayout {
  const vw = Math.max(1, viewport.width);
  const vh = Math.max(1, viewport.height);
  const width = Math.min(MAX_W, Math.max(MIN_W, Math.min(widget.width, vw)));
  const height = Math.min(MAX_H, Math.max(MIN_H, Math.min(widget.height, vh)));
  const x = Math.min(Math.max(0, widget.x), Math.max(0, vw - width));
  const y = Math.min(Math.max(0, widget.y), Math.max(0, vh - height));
  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
    pinned: widget.pinned === true,
  };
}

export function defaultOverlayLayout(viewport: ViewportSize): GameOverlayLayout {
  const gap = 16;
  const top = Math.round(Math.min(viewport.height * 0.12, 120));
  const totalW = DEFAULT_W * 2 + gap;
  const left = Math.round(Math.max(16, (viewport.width - totalW) / 2));
  const row2 = top + DEFAULT_H + gap;
  const base = (x: number, y: number, pinned = false): OverlayWidgetLayout =>
    clampOverlayWidget(
      { x, y, width: DEFAULT_W, height: DEFAULT_H, pinned },
      viewport,
    );
  return {
    nowPlaying: base(left, top),
    downloads: base(left + DEFAULT_W + gap, top),
    notifications: base(left, row2),
    glance: base(left + DEFAULT_W + gap, row2),
  };
}

function normalizeWidget(raw: unknown, fallback: OverlayWidgetLayout): OverlayWidgetLayout {
  if (typeof raw !== "object" || raw === null) return fallback;
  const r = raw as Partial<OverlayWidgetLayout>;
  return {
    x: finite(r.x, fallback.x),
    y: finite(r.y, fallback.y),
    width: finite(r.width, fallback.width),
    height: finite(r.height, fallback.height),
    pinned: r.pinned === true,
  };
}

export function normalizeOverlayLayout(
  raw: unknown,
  viewport: ViewportSize,
): GameOverlayLayout {
  const defaults = defaultOverlayLayout(viewport);
  if (typeof raw !== "object" || raw === null) return defaults;
  const r = raw as Partial<Record<OverlayWidgetId, unknown>>;
  const out = { ...defaults };
  for (const id of OVERLAY_WIDGET_IDS) {
    out[id] = clampOverlayWidget(normalizeWidget(r[id], defaults[id]), viewport);
  }
  return out;
}

export function anyOverlayWidgetPinned(layout: GameOverlayLayout): boolean {
  return OVERLAY_WIDGET_IDS.some((id) => layout[id].pinned);
}

export function loadOverlayLayout(viewport: ViewportSize): GameOverlayLayout {
  try {
    const raw = localStorage.getItem(GAME_OVERLAY_LAYOUT_KEY);
    if (!raw) return defaultOverlayLayout(viewport);
    return normalizeOverlayLayout(JSON.parse(raw) as unknown, viewport);
  } catch {
    return defaultOverlayLayout(viewport);
  }
}

export function saveOverlayLayout(layout: GameOverlayLayout): void {
  try {
    localStorage.setItem(GAME_OVERLAY_LAYOUT_KEY, JSON.stringify(layout));
  } catch {
    /* quota / private mode */
  }
}

export function setOverlayWidgetPinned(
  layout: GameOverlayLayout,
  id: OverlayWidgetId,
  pinned: boolean,
): GameOverlayLayout {
  return { ...layout, [id]: { ...layout[id], pinned } };
}
