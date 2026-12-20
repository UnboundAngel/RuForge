/**
 * The open flight, sampled at 30 fps from the reference recording: each row is how far along the
 * horizontal move, the vertical move and the growth the logo is at that frame (0 = title bar,
 * 1 = landed in the panel). Vertical leads and horizontal lags, which is what makes the downward swoop.
 */
const SAMPLES: ReadonlyArray<readonly [x: number, y: number, size: number]> = [
  [0, 0, 0],
  [0.003, 0.025, 0.06],
  [0.011, 0.052, 0.12],
  [0.02, 0.09, 0.17],
  [0.034, 0.164, 0.22],
  [0.054, 0.246, 0.28],
  [0.088, 0.354, 0.34],
  [0.145, 0.482, 0.42],
  [0.239, 0.618, 0.52],
  [0.37, 0.749, 0.63],
  [0.536, 0.858, 0.73],
  [0.675, 0.916, 0.81],
  [0.772, 0.945, 0.87],
  [0.843, 0.966, 0.92],
  [0.9, 0.979, 0.95],
  [0.94, 0.988, 0.975],
  [0.969, 0.994, 0.99],
  [0.989, 0.998, 0.997],
  [1, 1, 1],
];

/** Frames 13 to 31 of the reference: 18 frame steps at 30 fps. */
export const LOGO_FLIGHT_S = (SAMPLES.length - 1) / 30;
/** The reference lifts the logo five frames after the panel starts to appear. */
export const LOGO_LIFT_DELAY_S = 5 / 30;

/** Catmull-Rom through the samples, so speed changes smoothly between recorded frames. */
function sampleAt(i: number, c: 0 | 1 | 2): number {
  return SAMPLES[Math.max(0, Math.min(SAMPLES.length - 1, i))][c];
}

export function logoFlightProgress(t: number): { x: number; y: number; size: number } {
  const u = Math.max(0, Math.min(1, t)) * (SAMPLES.length - 1);
  const i = Math.min(Math.floor(u), SAMPLES.length - 2);
  const f = u - i;
  const at = (c: 0 | 1 | 2) => {
    const p0 = sampleAt(i - 1, c);
    const p1 = sampleAt(i, c);
    const p2 = sampleAt(i + 1, c);
    const p3 = sampleAt(i + 2, c);
    const v = 0.5 * (2 * p1 + (p2 - p0) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (3 * p1 - p0 - 3 * p2 + p3) * f * f * f);
    return Math.max(0, Math.min(1, v));
  };
  return { x: at(0), y: at(1), size: at(2) };
}
