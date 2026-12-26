import { isStraight, loopLength, strawCorners, straws } from "./corners";
import { ellipseFromAreaMoments, radialError } from "./ellipseFit";
import { bboxDiagonal, count, dist, pathLength, resample } from "./resample";
import {
  CIRCLE_RATIO, CLOSED_GAP, ELLIPSE_ERR, ELLIPSE_MAX_TILT_DEG, MAX_OVERSHOOT, OVERSHOOT_DEV,
  RECT_ANGLE_TOL_DEG, RECT_AXIS_TOL_DEG, RECT_SIDE_CHORD, RESAMPLE_N,
} from "./thresholds";
import type { Pts, Shape } from "./types";

const DEG = 180 / Math.PI;

/**
 * The stroke as a closed loop, cut where it comes back past its start, or null when it is open.
 * An overshoot must retrace the loop; a spiral's inner turns do not.
 */
export function closeLoop(p: Pts, len: number): Pts | null {
  const n = count(p);
  let j = n - 1;
  for (let i = n >> 1; i < n; i++) if (dist(p, i, 0) < dist(p, j, 0)) j = i;
  const loopLen = pathLength(p, 0, j);
  if (dist(p, j, 0) / loopLen > CLOSED_GAP || (len - loopLen) / loopLen > MAX_OVERSHOOT) return null;
  const maxDev = OVERSHOOT_DEV * bboxDiagonal(p);
  for (let i = j + 1; i < n; i++) {
    let near = Infinity;
    for (let k = 0; k <= j && near > maxDev; k++) near = Math.min(near, dist(p, i, k));
    if (near > maxDev) return null;
  }
  return resample(p, RESAMPLE_N, j, true);
}

const sideAngle = (p: Pts, a: number, b: number) => Math.atan2(p[b * 2 + 1] - p[a * 2 + 1], p[b * 2] - p[a * 2]);

function rect(loop: Pts): Shape | null {
  const perim = pathLength(loop, 0, RESAMPLE_N - 1, true);
  const found = strawCorners(loop, true, Math.ceil((0.1 * bboxDiagonal(loop)) / (perim / RESAMPLE_N)));
  if (found.length < 4) return null;
  // The closing gap or overshoot can add a soft corner; the four sharpest are the rect's.
  const s = straws(loop, true);
  const c = found.sort((a, b) => s[a] - s[b]).slice(0, 4).sort((a, b) => a - b);
  let worst = 0, longest = 0, axisOff = 0;
  for (let i = 0; i < 4; i++) {
    const a = c[i], b = c[(i + 1) % 4], z = c[(i + 2) % 4];
    if (!isStraight(loop, a, b, RECT_SIDE_CHORD)) return null;
    const turn = Math.abs(((sideAngle(loop, b, z) - sideAngle(loop, a, b)) * DEG + 540) % 360 - 180);
    worst = Math.max(worst, Math.abs(turn - 90));
    const side = loopLength(loop, a, b);
    if (side > longest) [longest, axisOff] = [side, Math.abs(((sideAngle(loop, a, b) * DEG) % 90 + 135) % 90 - 45)];
  }
  if (worst > RECT_ANGLE_TOL_DEG || axisOff > RECT_AXIS_TOL_DEG) return null;
  const xs = c.map((i) => loop[i * 2]).sort((a, b) => a - b);
  const ys = c.map((i) => loop[i * 2 + 1]).sort((a, b) => a - b);
  const x = (xs[0] + xs[1]) / 2, y = (ys[0] + ys[1]) / 2;
  return { kind: "rect", x, y, w: (xs[2] + xs[3]) / 2 - x, h: (ys[2] + ys[3]) / 2 - y, confidence: 1 - worst / RECT_ANGLE_TOL_DEG };
}

function ellipse(loop: Pts): Shape | null {
  const e = ellipseFromAreaMoments(loop);
  if (!e) return null;
  const tilt = Math.abs(e.theta) * DEG;
  if (Math.min(tilt, 90 - tilt) > ELLIPSE_MAX_TILT_DEG && e.a / e.b > 1.3) return null;
  const err = radialError(loop, e);
  if (err > ELLIPSE_ERR) return null;
  const confidence = 1 - err / ELLIPSE_ERR;
  if (e.b / e.a >= CIRCLE_RATIO) return { kind: "circle", cx: e.cx, cy: e.cy, r: (e.a + e.b) / 2, confidence };
  const [rx, ry] = tilt <= 45 ? [e.a, e.b] : [e.b, e.a];
  return { kind: "ellipse", cx: e.cx, cy: e.cy, rx, ry, confidence };
}

export const closedShape = (loop: Pts) => rect(loop) ?? ellipse(loop);
