import { count, dist, pathLength } from "./resample";
import { STRAIGHT_CHORD } from "./thresholds";
import type { Pts } from "./types";

const W = 3;

export function straws(p: Pts, closed: boolean) {
  const n = count(p);
  const out = new Float64Array(n).fill(Infinity);
  for (let i = closed ? 0 : W; i < (closed ? n : n - W); i++) out[i] = dist(p, (i - W + n) % n, (i + W) % n);
  return out;
}

function median(s: Float64Array) {
  const finite = s.filter(Number.isFinite).sort();
  return finite.length ? finite[finite.length >> 1] : Infinity;
}

/**
 * ShortStraw (Wolin et al. 2008): corners are local minima of the straw (chord over 2W points) under
 * 0.95 of the median. Corners within `minGap` indices merge; a corner whose neighbours span a straight
 * run is dropped. Open strokes keep both ends; closed loops list corners only.
 */
export function strawCorners(p: Pts, closed: boolean, minGap: number): number[] {
  const n = count(p);
  const s = straws(p, closed);
  const t = median(s) * 0.95;
  const found: number[] = [];
  // Every local minimum, not one per run under t: a small head (tip, leg end, tip) is one run.
  for (let i = 0; i < n; i++) {
    const before = s[(i - 1 + n) % n], after = s[(i + 1) % n];
    if (!(s[i] < t && s[i] < before && s[i] <= after)) continue;
    const prev = found[found.length - 1];
    if (prev === undefined || i - prev >= minGap) found.push(i);
    else if (s[i] < s[prev]) found[found.length - 1] = i;
  }
  if (!closed) return dropStraight(p, [0, ...found.filter((c) => c > 0 && c < n - 1), n - 1], false);
  if (found.length > 1 && found[0] + n - found[found.length - 1] < minGap) {
    found.splice(s[found[0]] < s[found[found.length - 1]] ? -1 : 0, 1);
  }
  return dropStraight(p, found, true);
}

/** Arc length from index a forward to b, wrapping on a closed loop. */
export function loopLength(p: Pts, a: number, b: number) {
  if (b >= a) return pathLength(p, a, b);
  const last = count(p) - 1;
  return pathLength(p, a, last) + dist(p, last, 0) + pathLength(p, 0, b);
}

export const isStraight = (p: Pts, a: number, b: number, min = STRAIGHT_CHORD) =>
  a !== b && dist(p, a, b) / (loopLength(p, a, b) || 1) >= min;

function dropStraight(p: Pts, c: number[], closed: boolean) {
  const m = () => c.length;
  for (let i = closed ? 0 : 1; i < (closed ? m() : m() - 1) && m() > 2; i++) {
    if (isStraight(p, c[(i - 1 + m()) % m()], c[(i + 1) % m()])) c.splice(i--, 1);
  }
  return c;
}
