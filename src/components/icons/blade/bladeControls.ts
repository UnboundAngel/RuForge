/** Player controls that redraw themselves, on the 24 grid: path strings from spring values alone. */

import { blend, clamp, cutBelow, inOut, mix, outC, plate, round, seg, shift, type Pt } from "./bladeMotion";
import { LOOP, NEXT, NEXT_BAR, ONE, RISE } from "./bladeShapes";

export const swell = (p: number) => Math.sin(Math.PI * clamp(p));
const turned = (pts: Pt[]): Pt[] => pts.map(([x, y, r]) => [24 - x, 24 - y, r]);

/** The same outline as `n` evenly spaced points from its upper left, so any two outlines can melt together. */
export function even(pts: Pt[], n = 72): Pt[] {
  const leg = pts.map(([x, y], i) => {
    const [u, v] = pts[(i + 1) % pts.length];
    return Math.hypot(u - x, v - y);
  });
  const total = leg.reduce((a, b) => a + b);
  const out: Pt[] = [];
  for (let k = 0, i = 0, run = 0; k < n; k++) {
    const want = (k / n) * total;
    while (run + leg[i] < want) run += leg[i++];
    const [x, y] = pts[i];
    const [u, v] = pts[(i + 1) % pts.length];
    const t = (want - run) / (leg[i] || 1);
    out.push([mix(x, u, t), mix(y, v, t)]);
  }
  const first = out.reduce((best, [x, y], i) => (x + y < out[best][0] + out[best][1] ? i : best), 0);
  return [...out.slice(first), ...out.slice(0, first)];
}

const PLAY: Pt[][] = [[[6.4, 3.6], [14.2, 8.3], [10.4, 12.1], [6.4, 16.1]], [[15.9, 9.3], [20.4, 12], [6.4, 20.4], [6.4, 18.8]]];
const PAUSE: Pt[][] = [[[6, 5.2], [9.8, 3.6], [9.8, 18.8], [6, 20.4]], [[14.2, 5.2], [18, 3.6], [18, 18.8], [14.2, 20.4]]];

/** `p`: 0 play, 1 pause. `k`: how far the button is pressed, which shuts the cut. */
export function drawPlay(p: number, k: number) {
  const slide = 1.2 * swell(p);
  const cut = 0.3 * k;
  const z = 1 - 0.1 * k;
  const a = shift(blend(PLAY[0], PAUSE[0], p), cut - slide, cut + slide);
  const b = shift(blend(PLAY[1], PAUSE[1], p), slide - cut, -slide - cut);
  const move = (12 - 12 * z).toFixed(3);
  return { d: plate([a, b]), transform: `translate(${move} ${move}) scale(${z.toFixed(3)})` };
}

const RISE_FLAT: Pt[] = RISE.map(([x, y, r], i) => [x, i > 1 && i < 7 ? y + 11.2 : i === 7 ? 18.9 : y, r]);

/** `p`: 0 flat lanes, 1 crossed. The rising lane passes over, so `under` needs `over` masked out of it. */
export function drawShuffle(p: number) {
  const over = round(blend(RISE_FLAT, RISE, p));
  return { over: plate([over]), under: plate([over.map(([x, y]) => [x, 24 - y])]) };
}

const DOT: Pt[] = Array.from({ length: 40 }, (_, i) => [
  12 + 2.1 * Math.cos((i * Math.PI) / 20),
  12 + 2.1 * Math.sin((i * Math.PI) / 20),
]);
const ONE_MARK = round(ONE);

/** The left end of the loop grows, and its tip is cut off and travels `into` the middle. */
function bud(e: number, into: Pt[]) {
  const d = 3.4 * outC(seg(e, 0, 0.35)) + 0.01;
  const t = inOut(seg(e, 0.3, 1));
  const tip: Pt[] = [[2.4, 12.15], [5, 9.55], [5, 9.6 + d], [2.4, 12.2 + d]];
  return shift(blend(even(tip), even(into), t), 0, -1.2 * swell(t));
}

/** `x`: 0 off, 1 all, 2 one, 3 off again. The 1 joins the right end on its way out. */
export function drawRepeat(x: number) {
  const u = ((x % 3) + 3) % 3;
  const mark =
    u === 0 ? []
    : u <= 1 ? [bud(u, DOT)]
    : u <= 2 ? [blend(even(DOT), even(ONE_MARK), inOut(u - 1))]
    : [turned(bud(3 - u, turned(ONE_MARK)))];
  return plate([round(LOOP), round(turned(LOOP)), ...mark]);
}

/** The triangle sinks into the bar while the next one grows out from behind it. `x` counts tracks. */
export function drawSkip(x: number, back: boolean) {
  const u = x - Math.floor(x);
  const run = 14.4 * u;
  const push = 1.4 * swell(seg(u, 0.08, 1));
  const s = clamp((run - 1.6) / 12);
  const swap = (pts: Pt[]): Pt[] => pts.map(([a, b]) => [b, a]);
  const side = (pts: Pt[]): Pt[] => (back ? pts.map(([a, b]) => [24 - a, b]) : pts);
  const moved: Pt[] = round(NEXT).map(([a, b]) => [a + run, 12 + (b - 12) * mix(1, 0.84, u)]);
  const old = swap(cutBelow(swap(moved), 17.9 + push));
  const grown: Pt[] = NEXT.map(([a, b, r = 0]) => [3.6 + (a - 3.6) * s, 12 + (b - 12) * s, r * s]);
  return plate([
    ...(old.length ? [side(old)] : []),
    ...(s > 0.01 ? [side(round(grown))] : []),
    round(shift(NEXT_BAR, back ? -14 - push : push, 0)),
  ]);
}

/** Along the diagonal: the stem slides out to the corner while the head folds into it and opens again at its
 *  other end. `p`: 0 enter full screen, 1 leave it. */
export function drawFull(p: number) {
  const at = (d: number, e: number, r: number): Pt => {
    const o = d + 0.9 * swell(p);
    return [(o + e) * Math.SQRT1_2 + 12, (e - o) * Math.SQRT1_2 + 12, r];
  };
  const c = Math.cos(Math.PI * p);
  const w = 6.08 * Math.max(0.02, Math.abs(c));
  const root = mix(6.65, 6.08, p);
  const lo = mix(1.84, 5.6, p);
  const hi = mix(7.1, 10.89, p);
  const inner = 0.6 * (1 - clamp(p));
  const outer = 0.6 * clamp(p);
  const head = [at(root, w, 0.7), at(root + (c < 0 ? -w : w), 0, 1.4), at(root, -w, 0.7)];
  const stem = [at(lo, 1.84, inner), at(hi, 1.84, outer), at(hi, -1.84, outer), at(lo, -1.84, inner)];
  return plate([head, stem].flatMap((s) => [round(s), round(turned(s))]));
}
