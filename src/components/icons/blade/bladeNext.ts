/** Icons that act out what happened (create, bell, queue, bin, right panel, recent), drawn on the 24 grid. */

import { swell } from "./bladeControls";
import { blend, clamp, cutBelow, fix, inOut, line, mix, outC, plate, round, seg, shift, step, type Pt } from "./bladeMotion";
import { CHEVRON, CHEVRON_BACK } from "./bladeSearchPanel";
import { band } from "./bladeVolume";

export type Mover = { x: number; to: number; v: number; run: (dt: number) => boolean };

/** `w`: how quick. `z`: 1 stops dead, less than 1 lands with a small rebound. */
export const spring = (x: number, w: number, z = 1): Mover => ({
  x,
  to: x,
  v: 0,
  run(dt) {
    return step(this, this.to, [w, z], dt);
  },
});

/** Steady progress toward a whole number, in steps a second; it hurries when more are waiting and runs back the way it came. */
export const clock = (x: number, rate: number, onStep?: (was: number, now: number) => void): Mover => ({
  x,
  to: x,
  v: 0,
  run(dt) {
    const was = this.x;
    const gap = this.to - was;
    const go = rate * Math.max(1, Math.abs(gap)) * dt;
    this.x = Math.abs(gap) <= go ? this.to : was + Math.sign(gap) * go;
    onStep?.(was, this.x);
    return this.x === this.to;
  },
});

const WHITE = "#fffaf0";
const outBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** The part of an outline on one side of the logo's cut, the line x + y = c. side: 1 upper left, -1 lower right. */
const sideOf = (pts: Pt[], c: number, side: number): Pt[] =>
  cutBelow(pts.map(([x, y]): Pt => [x, side * (x + y)]), side * c).map(([x, s]): Pt => [x, side * s - x]);
/** Both halves of an outline, each drawn back by `gap` from the cut, straight across it. */
const halves = (pts: Pt[], c: number, gap: number) => [1, -1].map((side) => sideOf(pts, c - side * gap * Math.SQRT2, side));

const spoke = (deg: number, from: number, to: number, h: number, r: number): Pt[] => {
  const c = Math.cos((deg * Math.PI) / 180);
  const s = Math.sin((deg * Math.PI) / 180);
  return round([[from, -h, from ? r : 0], [to, -h, r], [to, h, r], [from, h, from ? r : 0]]).map(
    ([a, b]): Pt => [12 + a * c - b * s, 12 + a * s + b * c],
  );
};

/** Each half of the plus is an elbow whose arms close onto one line, while a blade grows out along the cut. */
export function drawShut(p: number): string {
  const q = Math.max(0, (p - 0.15) / 0.85);
  const blade = 1.8 * Math.min(1, q);
  const arms = [[-90, -135], [180, 225], [90, 45], [0, 45]].map(([a, b], i) =>
    sideOf(spoke(mix(a, b, p), 0, mix(9, 9.8, p), 1.8, 1.2), 24 + (i < 2 ? -1 : 1) * mix(0.78, 2.7, Math.min(1, q)) * Math.SQRT2, i < 2 ? 1 : -1),
  );
  return plate([...arms, ...(q > 0.02 ? [spoke(-45, -9.8 * q, 9.8 * q, blade, Math.min(1.2, blade))] : [])]);
}

const DOME: Pt[] = [[10.6, 1.8, 1.3], [13.4, 1.8, 1.3], [13.4, 3.6, 0.3], [18.4, 4.6, 4.4], [18.4, 10.6, 2], [19.7, 14.4, 0.4], [4.3, 14.4, 0.4], [5.6, 10.6, 2], [5.6, 4.6, 4.4], [10.6, 3.6, 0.3]];
const LIP: Pt[] = [[3.7, 15.9, 0.4], [20.3, 15.9, 0.4], [21.7, 18.7, 1], [2.3, 18.7, 1]];
const CLAPPER: Pt[] = [[8.6, 20.2, 0.4], [15.4, 20.2, 0.4], [13.6, 22.7, 1], [10.4, 22.7, 1]];

/** `x` walks along `labels`, one step per change. `k`: the knock still ringing. `o`: popover open. `wave`: sound leaving. */
export function drawBell(x: number, labels: { text: string }[], k: number, o: number, wave: number) {
  const i = Math.floor(x);
  const u = x - i;
  const from = labels[i].text;
  const to = labels[i + 1]?.text ?? from;
  const up = u < 0.36 ? (u / 0.36) ** 2 : 1 - outC(seg(u, 0.36, 1));
  const lift = -4.6 * mix(from ? 1 : 0, to ? 1 : 0, inOut(seg(u, 0.3, 0.8)));
  const text = u < 0.36 ? from : to;
  const lip = lift - 1.5 * k + 0.7 * o;
  const dome = lift - 1.5 * o;
  const z = 1 + 0.09 * k;
  const body = [
    round(DOME).map(([a, b]): Pt => [12 + (a - 12) * (2 - z), 14.4 - (14.4 - b) * z + dome]),
    ...halves(round(LIP), 31.5, 0.75).map((s) => shift(s, 0, lip)),
  ];
  const w = wave - Math.floor(wave);
  const reach = mix(7.6, 12.4, outC(w));
  const thick = 0.95 * swell(w ** 0.7);
  if (thick > 0.03)
    for (const s of [1, -1]) {
      body.push(band((t) => {
        const a = mix(-0.5, 0.5, t);
        return [12 + s * reach * Math.cos(a), 9 + lift + reach * Math.sin(a)];
      }, thick, thick));
    }
  const low = 18.7 + lip;
  return {
    d: plate(body),
    mouth: `M-9 ${fix(low + 0.7)}h42v30h-42z`,
    text,
    textY: fix(low + 11.9 - 12 * up),
    textSize: text.length > 2 ? 12 : 13.3,
    clapper: text ? "" : line(shift(round(CLAPPER), 0, lip - 5 * up)),
  };
}

const PLAY_HEAD = plate([round([[2.8, 2.3, 0.9], [9.2, 6.1, 0.9], [2.8, 9.9, 0.9]])]);
const row = (y0: number, y1: number, l: number, r: number): Pt[][] => {
  const h = y1 - y0;
  return h > 0.05 ? [round([[l, y0, Math.min(1.1, h / 2)], [r, y0, 0.5], [r - h, y1, 0.2], [l, y1, Math.min(1.1, h / 2)]])] : [];
};
const rowAt = ([y, l, r]: number[]) => row(y - 1.45, y + 1.45, l, r);

/** `o`: panel open. `x` counts songs added: the new row shoots in from the right, hot, and the last one is squeezed out. */
export function drawQueue(o: number, x: number) {
  const u = x - Math.floor(x);
  const shove = inOut(seg(u, 0, 0.36));
  const slot = [[6.1, 11, 21.4], [13, 2.8, mix(17.8, 21.4, o)], [19.6, 2.8, mix(11.2, 21.4, o)]];
  const last = slot[2];
  const down = slot[1].map((v, i) => mix(v, last[i], shove));
  const rows = u
    ? [...rowAt(slot[0]), ...rowAt(down), ...row(mix(18.15, 21.05, clamp(shove * 1.9)), 21.05, last[1], last[2])]
    : slot.flatMap(rowAt);
  const l = mix(22, 2.8, outC(seg(u, 0.22, 0.6)));
  const r = mix(24.4, slot[1][2], inOut(seg(u, 0.34, 0.85)));
  return {
    d: PLAY_HEAD + plate(rows),
    hot: u > 0.22 && r - l > 3.2 ? plate(rowAt([13, l, r])) : "",
    fill: `color-mix(in srgb, ${WHITE} ${fix(100 - 100 * seg(u, 0.55, 1))}%, currentColor)`,
  };
}

const LID: Pt[] = [[7.4, 2, 1.2], [17.4, 2], [14.8, 4.6], [21.6, 4.6, 0.8], [21.6, 7.5, 0.4], [2.4, 7.5, 0.4], [2.4, 4.6, 0.8], [7.4, 4.6]];
const HINT: Pt[] = [[12, 11.7, 0.5], [16.2, 15.9, 0.5], [14.7, 17.4, 0.5], [12, 14.7], [12, 14.7], [9.3, 17.4, 0.5], [7.8, 15.9, 0.5]];
const TUB: Pt[] = [[3.9, 9.1, 0.4], [6.3, 9.1, 0.4], [7.1, 19.5, 1], [16.9, 19.5, 1], [17.7, 9.1, 0.4], [20.1, 9.1, 0.4], [18.9, 21.8, 2.8], [5.1, 21.8, 2.8]];
const BACK: Pt[] = [[12, 9.7, 0.5], [16, 13.9, 0.5], [13.7, 13.9], [13.7, 18, 0.4], [10.3, 18, 0.4], [10.3, 13.9], [8, 13.9, 0.5]];
const ITEM: Pt[] = [[12, 12.2], [15.8, 12.2, 0.9], [15.8, 15], [15.8, 18, 0.9], [8.2, 18, 0.9], [8.2, 15], [8.2, 12.2, 0.9]];

/** `x`: items in the bin, so putting one in and taking it out are the same road. `a`: the item flies as an arrow.
 *  Even an empty bin shows a small mark pointing back out, so it never reads as the plain delete bin. */
export function drawBin(x: number, a: number): string {
  const i = Math.floor(x);
  const u = x - i;
  const wide = inOut(seg(u, 0, 0.24)) * (1 - inOut(seg(u, 0.56, 0.86)));
  const lid = halves(round(LID), 18.4, 0.75).map((s, k) => shift(s, wide * (k ? 4.8 : -8), 0));
  const solids = [...lid, round(TUB)];
  if (u < 0.6) solids.push(round(i ? BACK : HINT).map(([px, py]): Pt => [px, 18 - (18 - py) * (1 - inOut(seg(u, 0.3, 0.6)))]));
  if (u) {
    const land = outBack(seg(u, 0.56, 1));
    const grow = outC(seg(u, 0, 0.18));
    const y = mix(-19, 0, seg(u, 0.14, 0.56) ** 1.7);
    solids.push(round(blend(ITEM, BACK, u < 0.56 ? a : mix(a, 1, land))).map(([px, py]): Pt => [px, 18 - (18 - py) * grow + y]));
  }
  return plate(solids);
}

/** The left sidebar icon with the strip on the right. The cut keeps the logo's direction, only the layout is mirrored. */
export function drawSide(p: number, v: number): string {
  const q = clamp(v * 0.42, -3, 2.6);
  const x = 16.6 - q;
  const flat = ([a, b, r]: Pt): Pt => [24 - a, b, r];
  return plate(
    [
      round([[x, 4], [21.5, 4, 2.8], [21.5, 8.6], [x, 30.1 - x]]),
      round([[x, 32.4 - x], [21.5, 10.9], [21.5, 20, 2.8], [x, 20]]),
      round([[2.5, 4, 2.8], [14.8 - q, 4], [14.8 - q, 20], [2.5, 20, 2.8]]),
    ],
    [round(shift(blend(CHEVRON, CHEVRON_BACK, p).map(flat), -q * 0.5, 0))],
  );
}

const CX = 13.9;
const RAD = 7.9;
const DISC = plate([
  Array.from({ length: 40 }, (_, i): Pt => [CX + RAD * Math.cos((i * Math.PI) / 20), 12 + RAD * Math.sin((i * Math.PI) / 20)]),
]);

/** The crescent of the disc moved `d` left that shows past a slightly larger circle moved `m` left. */
function sliver(d: number, m: number): Pt[] {
  const R = RAD + 1.5;
  const e = d - m;
  const k = (RAD * RAD - R * R - e * e) / (2 * e);
  const y = Math.sqrt(Math.max(0, R * R - k * k));
  const a = Math.atan2(y, k + e);
  const b = Math.atan2(y, k);
  return Array.from({ length: 49 }, (_, i): Pt => {
    const t = i / 24;
    if (i < 25) return [CX - d + RAD * Math.cos(mix(a, 2 * Math.PI - a, t)), 12 + RAD * Math.sin(mix(a, 2 * Math.PI - a, t))];
    const back = mix(2 * Math.PI - b, b, t - 1);
    return [CX - m + R * Math.cos(back), 12 + R * Math.sin(back)];
  });
}

/** `x` counts selections. The disc slides a new sliver out from under itself while its hands are drawn in. */
export function drawRecent(x: number) {
  const u = x - Math.floor(x);
  const go = inOut(seg(u, 0.12, 0.8));
  const fresh = 4.2 * go;
  const left = 2.7 * (1 - go);
  const reach = u < 0.4 ? 1 - inOut(u / 0.4) : outBack(seg(u, 0.52, 1));
  return {
    hands: `M${CX} ${fix(12 - 5.1 * reach)}L${CX} 12L${fix(CX + 3.3 * reach)} ${fix(12 + 2.1 * reach)}`,
    disc: DISC,
    slivers: plate([...(left > 0.03 ? [sliver(fresh + 1.5 + left, fresh)] : []), ...(fresh > 1.55 ? [sliver(fresh, 0)] : [])]),
  };
}
