/** The pipeline's live canvas, for gestures that animate while the pointer holds still (snap ghost and morph). */
type Layer = { wake(): void; ctx(): CanvasRenderingContext2D | null };

let layer: Layer | null = null;

export function bindLiveLayer(l: Layer) {
  layer = l;
  return () => {
    if (layer === l) layer = null;
  };
}

/** Schedules one live frame; a frame only runs while a gesture is active. */
export const wakeLive = () => layer?.wake();

/** Scaled to image px; still valid after a gesture ends, until the next frame clears it. */
export const liveCtx = () => layer?.ctx() ?? null;

/** drawMark sets globalAlpha itself, so a ghost fades through a filter instead. */
export function withAlpha(alpha: number, draw: () => void) {
  const ctx = liveCtx();
  if (!ctx) return;
  ctx.filter = `opacity(${alpha})`;
  draw();
  ctx.filter = "none";
}
