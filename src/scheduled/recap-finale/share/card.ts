import grainUrl from "../prints/grain.png";
import type { Cast } from "../prints/castCovers";
import { INK, PAPER, RED } from "../prints/ink";
import { count, hoursOf, monthName } from "../slides/slide";
import { splitLines } from "../stage/Fit";
import type { RecapBundle } from "../types";

export const CARD_W = 560;
export const CARD_H = 694;
/** Sharper than the screen, so the saved picture holds up when shared. */
const CARD_SCALE = 2;
const PITCH = 134;
const EDGE = 16;
const GAP = 8;

type Box = { x: number; y: number; w: number; h: number };
type Words = Box & { hot?: boolean; lines: string[]; note?: string };
export type CardLayout = { covers: (Box & { tile: number })[]; words: Words[] };

const box = (col: number, row: number, cols: number, rows: number): Box => ({
  x: EDGE + col * PITCH,
  y: EDGE + row * PITCH,
  w: cols * PITCH - GAP,
  h: rows * PITCH - GAP,
});

/** What each block says; a stat with nothing to show is falsy. */
function cardStats(data: RecapBundle) {
  const since = data.since.share;
  const music = data.listenSec >= 3600;
  const time = hoursOf(music ? data.listenSec : data.watchSec);
  const unit = time === 1 ? "hour" : "hours";
  const year = { hot: true, lines: [String(data.year)], note: since === undefined ? undefined : `since ${monthName(since)}` };
  const downloads = data.downloads > 0 && { lines: [count(data.downloads)], note: data.downloads === 1 ? "download" : "downloads" };
  const hours = time > 0 && { lines: [count(time)], note: music ? unit : `${unit} watched` };
  const type = data.personality && { hot: true, lines: [data.personality.label] };
  return { year, downloads, hours, type };
}

export function cardLayout(data: RecapBundle, cast: Cast): CardLayout {
  const { year, downloads, hours, type } = cardStats(data);
  const artist = data.topArtist?.label;

  if (cast.prints.length === 0) {
    const rows = [year, artist && { lines: [artist] }, downloads, hours, type].filter((r) => !!r);
    return { covers: [], words: rows.map((r, n) => ({ ...r, ...box(0, (n * 5) / rows.length, 4, 5 / rows.length) })) };
  }

  const words: Words[] = [{ ...year, ...box(2, 0, 2, 1) }];
  const free = [box(2, 1, 1, 1), box(3, 1, 1, 1), box(2, 2, 1, 1), box(3, 2, 1, 1), box(0, 3, 1, 1), box(1, 3, 1, 1), box(2, 4, 1, 1), box(3, 4, 1, 1)];
  for (const [stat, col, row] of [[downloads, 0, 2], [hours, 2, 3], [type, 0, 4]] as const) {
    if (stat) words.push({ ...stat, ...box(col, row, 2, 1) });
    else free.push(box(col, row, 1, 1), box(col + 1, row, 1, 1));
  }

  const tiles = [...cast.card];
  const hero = box(0, 0, 2, 2);
  const covers: CardLayout["covers"] = [];
  if (!artist || cast.artist !== null) covers.push({ ...hero, tile: cast.artist ?? tiles.shift()! });
  if (artist) words.push(cast.artist === null ? { ...hero, lines: splitLines(artist, 3) } : { ...hero, y: hero.y + hero.h - 74, h: 74, lines: [artist] });
  free.slice(0, tiles.length).forEach((b, n) => covers.push({ ...b, tile: tiles[n] }));
  return { covers, words };
}

let grain: Promise<HTMLImageElement> | null = null;
export function loadGrain(): Promise<HTMLImageElement> {
  const img = Object.assign(new Image(), { src: grainUrl });
  return (grain ??= img.decode().then(() => img));
}

/** A canvas context cleared and scaled to sheet units. */
export function cardContext(canvas: HTMLCanvasElement, w = CARD_W, h = CARD_H, scale = CARD_SCALE): CanvasRenderingContext2D {
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.scale(scale, scale);
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

export function drawSheet(ctx: CanvasRenderingContext2D, texture: HTMLImageElement, w = CARD_W, h = CARD_H, color = PAPER) {
  for (const fill of [color, ctx.createPattern(texture, "repeat")!]) {
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, w, h);
  }
}

export function drawCovers(ctx: CanvasRenderingContext2D, { covers }: CardLayout, { prints }: Cast) {
  for (const { tile, x, y, w, h } of covers) ctx.drawImage((prints[tile].solid ?? prints[tile].paper)!, x, y, w, h);
}

export function drawWords(ctx: CanvasRenderingContext2D, { words }: CardLayout) {
  const measure = (text: string, size: number) => {
    ctx.font = `${size}px Anton`;
    return ctx.measureText(text).width;
  };
  for (const { x, y, w, h, hot, lines, note } of words) {
    ctx.fillStyle = hot ? RED : INK;
    ctx.fillRect(x, y, w, h);
    const small = 26;
    const noteText = note?.toUpperCase() ?? "";
    const noteWidth = noteText ? measure(noteText, small) + 12 : 0;
    // Anton's capitals are about 0.86 of the font size tall.
    const sizeOf = (set: string[]) => Math.min(
      noteText ? 68 : 118,
      (h - 22) / (0.86 * set.length + 0.12 * (set.length - 1)),
      ...set.map((l) => (100 * (w - 32 - noteWidth)) / measure(l, 100)),
    );
    const given = lines.map((l) => l.toUpperCase());
    const split = given.length === 1 ? splitLines(given[0], 2) : given;
    const text = sizeOf(split) > sizeOf(given) ? split : given;
    const size = sizeOf(text);
    const cap = size * 0.86;
    const step = cap + size * 0.12;
    const top = y + (h - (step * text.length - size * 0.12)) / 2;
    text.forEach((line, n) => {
      const width = measure(line, size);
      const left = x + (w - width - noteWidth) / 2;
      ctx.fillStyle = PAPER;
      ctx.fillText(line, left, top + cap + step * n);
      if (!noteText) return;
      measure(noteText, small);
      ctx.fillStyle = hot ? PAPER : RED;
      ctx.fillText(noteText, left + width + 12, top + cap + step * n);
    });
  }
}
