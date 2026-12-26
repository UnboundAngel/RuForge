import { isStraight, strawCorners } from "./corners";
import { count, dist, pathLength } from "./resample";
import { HEAD_ANGLE, HEAD_MAX_FRAC, HEAD_ZONE, STROKE_HEAD_MAX_DEG } from "./thresholds";
import type { Pts } from "./types";

/** Points back from the tip that give the shaft direction there. */
const TANGENT_BACK = 3;
const LEG_CHORD = 0.9;

const deg = (ux: number, uy: number, vx: number, vy: number) =>
  (Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / (Math.hypot(ux, uy) * Math.hypot(vx, vy) || 1)))) * 180) / Math.PI;

/**
 * Angle between the leg (tip+1 -> j) and the reversed shaft (tip-1 -> back). Both skip the corner point: a
 * sparse stroke's resampled corner often falls short of the real tip, which widened the angle by 3 to 8 degrees.
 */
function offShaft(p: Pts, tip: number, back: number, j: number) {
  const a = tip - 1, b = j - tip > 1 ? tip + 1 : tip;
  return deg(p[j * 2] - p[b * 2], p[j * 2 + 1] - p[b * 2 + 1], p[back * 2] - p[a * 2], p[back * 2 + 1] - p[a * 2 + 1]);
}

/**
 * Single-stroke head: the first corner in the last HEAD_ZONE of the stroke where the pen turns back
 * along the shaft (a hook, or the first leg of a retraced V). Everything drawn after that leg must stay
 * around the tip, so a stroke that carries on (Z, zigzag) is not a head.
 */
export function hookHead(p: Pts, len: number): { tip: number; headLen: number } | null {
  const n = count(p);
  const c = strawCorners(p, false, 2);
  let arc = 0, at = 0;
  for (let ci = 1; ci < c.length - 1; ci++) {
    const k = c[ci], next = c[ci + 1];
    arc += pathLength(p, at, k);
    at = k;
    if (arc < (1 - HEAD_ZONE) * len || k <= TANGENT_BACK) continue;
    const legLen = pathLength(p, k, next);
    const reach = dist(p, k, next);
    const a = offShaft(p, k, k - 1 - TANGENT_BACK, next);
    // A curl at the end of an underline also turns back near the tip; its first "leg" is curved.
    if (legLen > HEAD_MAX_FRAC * arc || a < HEAD_ANGLE[0] || a > HEAD_ANGLE[1] || reach / legLen < LEG_CHORD) continue;
    let stays = true;
    // A quick V's second barb runs up to half again as long as the first.
    for (let i = next + 1; i < n && stays; i++) stays = dist(p, k, i) <= 1.6 * reach;
    if (stays) return { tip: k, headLen: reach };
  }
  return null;
}

type Leg = { x: number; y: number; len: number };

/** Head legs of a separate stroke, as vectors out of the point where they meet. */
function headLegs(h: Pts, tipX: number, tipY: number): { mx: number; my: number; legs: Leg[] } | null {
  const n = count(h);
  const chord = dist(h, 0, n - 1) || 1;
  const ex = h[(n - 1) * 2] - h[0], ey = h[(n - 1) * 2 + 1] - h[1];
  let k = 0, far = 0;
  for (let i = 1; i < n - 1; i++) {
    const d = Math.abs((h[i * 2] - h[0]) * ey - (h[i * 2 + 1] - h[1]) * ex) / chord;
    if (d > far) [far, k] = [d, i];
  }
  const leg = (i: number, m: number): Leg => ({ x: h[i * 2] - h[m * 2], y: h[i * 2 + 1] - h[m * 2 + 1], len: dist(h, i, m) });
  if (far / chord < 0.2) {
    if (!isStraight(h, 0, n - 1, 0.9)) return null;
    const m = Math.hypot(h[0] - tipX, h[1] - tipY) <= Math.hypot(h[(n - 1) * 2] - tipX, h[(n - 1) * 2 + 1] - tipY) ? 0 : n - 1;
    return { mx: h[m * 2], my: h[m * 2 + 1], legs: [leg(n - 1 - m, m)] };
  }
  if (!isStraight(h, 0, k, 0.85) || !isStraight(h, k, n - 1, 0.85)) return null;
  return { mx: h[k * 2], my: h[k * 2 + 1], legs: [leg(0, k), leg(n - 1, k)] };
}

/**
 * Head drawn as its own stroke after the shaft (Xournal++ ShapeRecognizer rules, numbers only).
 * Returns which shaft end is the tip.
 */
export function strokeHead(h: Pts, shaft: Pts): { tipAtStart: boolean; headLen: number } | null {
  const n = count(shaft);
  const hx = h[0] + h[h.length - 2], hy = h[1] + h[h.length - 1];
  const dEnd = Math.hypot(shaft[(n - 1) * 2] * 2 - hx, shaft[(n - 1) * 2 + 1] * 2 - hy);
  const tipAtStart = Math.hypot(shaft[0] * 2 - hx, shaft[1] * 2 - hy) < dEnd;
  const tip = tipAtStart ? 0 : n - 1, back = tipAtStart ? TANGENT_BACK : n - 1 - TANGENT_BACK;
  const tx = shaft[tip * 2], ty = shaft[tip * 2 + 1];
  const head = headLegs(h, tx, ty);
  if (!head) return null;
  const rx = shaft[back * 2] - tx, ry = shaft[back * 2 + 1] - ty, rl = Math.hypot(rx, ry) || 1;
  const shaftLen = pathLength(shaft);
  const angles = head.legs.map((l) => deg(l.x, l.y, rx, ry));
  const sides = head.legs.map((l) => rx * l.y - ry * l.x);
  const lens = head.legs.map((l) => l.len);
  const legLen = lens.reduce((s, l) => s + l, 0) / lens.length;
  if (lens.some((l) => l > 0.8 * shaftLen) || angles.some((a) => a < 5 || a > STROKE_HEAD_MAX_DEG)) return null;
  if (lens.length === 2 && (Math.abs(angles[0] - angles[1]) > 30 || Math.max(...lens) > 2 * Math.min(...lens) || sides[0] * sides[1] >= 0)) return null;
  const mx = head.mx - tx, my = head.my - ty;
  const along = -(mx * rx + my * ry) / rl, side = Math.abs(mx * ry - my * rx) / rl;
  if (side > 0.25 * legLen || along < -0.3 * legLen || along > 0.7 * legLen) return null;
  return { tipAtStart, headLen: legLen };
}
