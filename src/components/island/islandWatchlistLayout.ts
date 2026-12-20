import type { IslandWatchlist } from "./IslandWatchlistContent";

export const ISLAND_WATCHLIST_MAX_FACES = 3;
export const ISLAND_WATCHLIST_MAX_ROWS = 6;

/*
 * Expanded panel: 350 wide, height from row count. Max three rows keeps it under the 280px island cap.
 * Thumb 80x45 is 16:9; the row padding around it makes the row 57px.
 */
const EXPANDED_W = 350;
const EXPANDED_PAD_Y = 12;
const EXPANDED_HEADER_H = 24;
const EXPANDED_HEADER_GAP = 10;
const EXPANDED_ROW_H = 57;
const EXPANDED_ROW_GAP = 2;
const EXPANDED_FOOTER_GAP = 8;
const EXPANDED_FOOTER_H = 16;

export function islandWatchlistExpandedDims(rowCount: number) {
  const n = Math.max(1, rowCount);
  return {
    width: EXPANDED_W,
    height:
      EXPANDED_PAD_Y * 2 +
      EXPANDED_HEADER_H +
      EXPANDED_HEADER_GAP +
      n * EXPANDED_ROW_H +
      (n - 1) * EXPANDED_ROW_GAP +
      EXPANDED_FOOTER_GAP +
      EXPANDED_FOOTER_H,
    borderRadius: 24,
  };
}

/** Faces: pl-2 (8) plus each 24px face overlapping the previous by 8px. */
const PILL_FACES_LEAD = 8;
const PILL_FACE_STEP = 16;
/** px-3.5 on both sides, gap-2.5 between the faces and the label. */
const PILL_PAD_X = 14;
const PILL_GAP = 10;
const PILL_MIN_W = 120;
const PILL_MAX_W = 240;
const PILL_LABEL_MAX_CHARS = 18;

export function islandWatchlistCountLabel(count: number): string {
  return count === 1 ? "1 new upload" : `${count} new uploads`;
}

/**
 * "3 new" reads clearly beside the channel faces and keeps the pill short. A single upload shows
 * its channel name instead, since that is the more useful word for one video.
 */
export function islandWatchlistPillLabel(w: IslandWatchlist): string {
  if (w.count !== 1) return `${w.count} new`;
  const channel = w.rows[0]?.channel.trim() ?? "";
  if (!channel) return "1 new";
  return channel.length > PILL_LABEL_MAX_CHARS
    ? `${channel.slice(0, PILL_LABEL_MAX_CHARS - 1)}\u2026`
    : channel;
}

let measureCtx: CanvasRenderingContext2D | null = null;
function pillTextWidth(text: string): number {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 6.4;
  measureCtx.font = `500 12px ${getComputedStyle(document.body).fontFamily || "Inter, sans-serif"}`;
  return measureCtx.measureText(text).width;
}

export function islandWatchlistCollapsedWidth(w: IslandWatchlist): number {
  const faces = w.faces.length === 0 ? 0 : PILL_FACES_LEAD + PILL_FACE_STEP * w.faces.length;
  const natural = PILL_PAD_X * 2 + faces + PILL_GAP + Math.ceil(pillTextWidth(islandWatchlistPillLabel(w)));
  return Math.min(PILL_MAX_W, Math.max(PILL_MIN_W, natural));
}
