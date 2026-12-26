import type { Cast } from "../prints/castCovers";
import { INK, PAPER, RED } from "../prints/ink";
import { cardContext, drawSheet, loadGrain } from "./card";

const W = 912;
const H = 400;
/** Center, size and turn of each cover in the pile, back to front. */
const PILE = [[880, 60, 210, 12], [560, 74, 190, -9], [850, 330, 230, -7], [570, 330, 200, 8], [715, 200, 290, -4]];

/** The bell card's picture: the year beside a pile of the user's own covers. */
export async function noteArt(year: number, cast: Cast): Promise<string> {
  const canvas = document.createElement("canvas");
  const ctx = cardContext(canvas, W, H, 1);
  drawSheet(ctx, await loadGrain(), W, H, RED);

  const front = [...new Set([...cast.card, ...cast.songs, cast.artist])].filter((i) => i !== null).slice(0, PILE.length).reverse();
  front.forEach((tile, n) => {
    const [x, y, s, deg] = PILE[PILE.length - front.length + n];
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((deg * Math.PI) / 180);
    ctx.fillStyle = INK;
    ctx.fillRect(-s / 2 + 5, -s / 2 + 6, s, s);
    ctx.drawImage((cast.prints[tile].solid ?? cast.prints[tile].paper)!, -s / 2, -s / 2, s, s);
    ctx.restore();
  });

  ctx.font = "100px Anton";
  const wide = front.length ? 380 : W - 80;
  const size = Math.min(300, (100 * wide) / ctx.measureText(String(year)).width);
  ctx.font = `${size}px Anton`;
  ctx.fillStyle = front.length ? PAPER : INK;
  ctx.fillText(String(year), 40, H / 2 + size * 0.43);
  // JPEG: WebKitGTK cannot encode WebP, and a PNG of this grain is several times larger.
  return canvas.toDataURL("image/jpeg", 0.82);
}
