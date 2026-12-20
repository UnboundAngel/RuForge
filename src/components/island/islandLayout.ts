import type { IslandDownload } from "./IslandDownloadContent";

/** One finished download keeps its title; a run of them sums up once the queue is empty. */
export function islandDownloadTitle(download: IslandDownload): string {
  const n = download.doneCount ?? 0;
  return n > 1 && download.remaining === 0 ? `${n} downloads finished` : download.title;
}

/**
 * Music and download pills trade places by squeezing the shell to the idle pill and springing back
 * out: the old content shrinks with it, the new content grows once the squeeze lets go.
 */
export const ISLAND_SWAP_SQUEEZE_MS = 150;
const SWAP_SCALE = 0.55;
const SWAP_DELAY = ISLAND_SWAP_SQUEEZE_MS / 1000;
export const ISLAND_SWAP_CONTENT = {
  initial: { opacity: 0, scale: SWAP_SCALE },
  animate: {
    opacity: 1,
    scale: 1,
    transition: {
      scale: { type: "spring" as const, stiffness: 350, damping: 27, mass: 0.8, delay: SWAP_DELAY },
      opacity: { duration: 0.08, delay: SWAP_DELAY },
    },
  },
  exit: {
    opacity: 0,
    scale: SWAP_SCALE,
    transition: { duration: SWAP_DELAY, ease: [0.4, 0, 1, 1] as const },
  },
};

export const DOWNLOAD_ISLAND_WIDTH = 220;
const DOWNLOAD_ISLAND_MIN_WIDTH = 140;
/** pl-1.5 + thumb + gap, then gap + pr-3.5 around the status slot. */
const DOWNLOAD_ISLAND_CHROME_W = 6 + 24 + 10 + 10 + 14;

let measureCtx: CanvasRenderingContext2D | null = null;
function titleTextWidth(text: string): number {
  measureCtx ??= document.createElement("canvas").getContext("2d");
  if (!measureCtx) return text.length * 6.6;
  measureCtx.font = `500 12px ${getComputedStyle(document.body).fontFamily || "Inter, sans-serif"}`;
  return measureCtx.measureText(text).width;
}

/** Hugs the title, capped at the music pill's resting width; past that the title marquees. */
export function downloadIslandWidth(download: IslandDownload): number {
  const status = download.doneCount ? 14 : download.waiting ? 24 : download.pct != null ? 30 : 12;
  const extra = download.remaining > 0 ? 6 + 7 * (String(download.remaining).length + 1) : 0;
  const title = islandDownloadTitle(download);
  const natural = DOWNLOAD_ISLAND_CHROME_W + Math.ceil(titleTextWidth(title)) + status + extra;
  return Math.min(DOWNLOAD_ISLAND_WIDTH, Math.max(DOWNLOAD_ISLAND_MIN_WIDTH, natural));
}

export function captureIslandWidthForCaption(caption: string): number {
  const text = caption.trim() || "Captured";
  return Math.min(200, Math.max(136, Math.ceil(text.length * 6.5) + 40));
}

export function noticeIslandWidth(message: string): number {
  return Math.min(350, Math.max(160, Math.ceil(message.length * 6.4) + 60));
}

export const DOWNLOAD_EXPANDED = { pad: 14, headerH: 20, headerGap: 10, rowH: 44, rowGap: 4 };

export function islandDownloadExpandedDims(rows: number) {
  const { pad, headerH, headerGap, rowH, rowGap } = DOWNLOAD_EXPANDED;
  const n = Math.max(1, rows);
  return {
    width: 350,
    height: pad * 2 + headerH + headerGap + n * rowH + (n - 1) * rowGap,
    borderRadius: 24,
  };
}
