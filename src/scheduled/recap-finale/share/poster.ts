import type { Cast } from "../prints/castCovers";
import { RED } from "../prints/ink";
import { H, seat, seatOf, turn, W, wall, type Spot, type View } from "../stage/geometry";
import { CARD_H, CARD_W, cardContext, drawCovers, drawSheet, drawWords, loadGrain, type CardLayout } from "./card";

const LEFT = (W - CARD_W) / 2;
const TOP = (H - CARD_H) / 2;
const TILT = -2;
const MAX_PIXELS_WIDE = 3840;

const hidden = ({ x, y, s }: Spot) => x > LEFT + 20 && y > TOP + 20 && x + s < LEFT + CARD_W - 20 && y + s < TOP + CARD_H - 20;

/** The covers not on the card fill the wall behind it, starting with the places the card does not hide. */
export function wallSpots({ covers }: CardLayout, view: View): Map<number, Spot> {
  const onCard = new Set(covers.map((c) => c.tile));
  const cells = wall(view).sort((a, b) => Number(hidden(a)) - Number(hidden(b)));
  const free = [...new Set(Array.from({ length: cells.length * 2 }, (_, n) => seatOf(n)))].filter((tile) => !onCard.has(tile));
  return seat(cells.map((c) => ({ ...c, look: "red" as const })), free);
}

export function cardSpots({ covers }: CardLayout): Map<number, Spot> {
  return new Map(covers.map(({ tile, x, y, w }) =>
    [tile, { ...turn({ x: LEFT + x, y: TOP + y, s: w }, TILT), z: 4, look: "solid" }]));
}

/** The last slide as a picture: the wall and the card on it, in the window's shape, without the controls. */
export async function drawPoster(layout: CardLayout, cast: Cast, view: View): Promise<HTMLCanvasElement> {
  const w = view.right - view.left;
  const h = view.bottom - view.top;
  // The sheet sits a little low under the title bar on screen; in the picture it is centered.
  const frame: View = { left: (W - w) / 2, top: (H - h) / 2, right: (W + w) / 2, bottom: (H + h) / 2 };
  const scale = Math.min(2, MAX_PIXELS_WIDE / w);
  const texture = await loadGrain();
  const canvas = document.createElement("canvas");
  const ctx = cardContext(canvas, w, h, scale);

  drawSheet(ctx, texture, w, h, RED);
  ctx.translate(-frame.left, -frame.top);
  if (cast.prints.length) {
    for (const [tile, { x, y, s }] of wallSpots(layout, frame)) ctx.drawImage(cast.prints[tile].red!, x, y, s, s);
  }

  ctx.translate(W / 2, H / 2);
  ctx.rotate((TILT * Math.PI) / 180);
  ctx.translate(-CARD_W / 2, -CARD_H / 2);
  ctx.save();
  // Canvas shadows ignore the scale.
  Object.assign(ctx, { shadowColor: "rgb(10 6 4 / 0.5)", shadowBlur: 50 * scale, shadowOffsetY: 18 * scale });
  ctx.fillRect(0, 0, CARD_W, CARD_H);
  ctx.restore();
  drawSheet(ctx, texture);
  drawCovers(ctx, layout, cast);
  drawWords(ctx, layout);
  return canvas;
}
