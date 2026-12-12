/**
 * Turns a drawn curve into the gain each filter actually gets. Octave-wide neighbours overlap, so
 * feeding the drawn values straight in piles boost up between bands: Bass Booster drawn at +4 dB
 * on 125 Hz played +5.4 dB there and +3 dB at 200 Hz, which is the mud. Solving for the filter
 * gains makes the summed response land on every dot, so what plays is what the curve shows.
 */

import { EQ_BANDS_HZ } from "./eqPresets";

/** One octave between bands. */
export const EQ_PEAK_Q = 1.41;
/** Steep zigzag curves need filters past the drawn range to hit their dots; past this the solve is nonsense. */
const FILTER_GAIN_LIMIT_DB = 24;
const SOLVE_PASSES = 3;
const STEP_DB = 0.5;

/** |H|^2 of one biquad polynomial c0 + c1 z^-1 + c2 z^-2 at angular frequency w. */
function polyPower(c0: number, c1: number, c2: number, w: number): number {
  const re = c0 + c1 * Math.cos(w) + c2 * Math.cos(2 * w);
  const im = c1 * Math.sin(w) + c2 * Math.sin(2 * w);
  return re * re + im * im;
}

/** Response in dB of a Web Audio "peaking" BiquadFilter, from the spec's coefficients. */
function peakingResponseDb(centerHz: number, gainDb: number, hz: number, sampleRate: number): number {
  const a = 10 ** (gainDb / 40);
  const w0 = (2 * Math.PI * centerHz) / sampleRate;
  const alpha = Math.sin(w0) / (2 * EQ_PEAK_Q);
  const mid = -2 * Math.cos(w0);
  const w = (2 * Math.PI * hz) / sampleRate;
  const num = polyPower(1 + alpha * a, mid, 1 - alpha * a, w);
  const den = polyPower(1 + alpha / a, mid, 1 - alpha / a, w);
  return 10 * Math.log10(num / den);
}

/** Summed response in dB of the whole bank at `hz`. */
export function eqResponseDb(filterGains: readonly number[], hz: number, sampleRate: number): number {
  let db = 0;
  for (let j = 0; j < EQ_BANDS_HZ.length; j++) {
    const g = filterGains[j] ?? 0;
    // A 0 dB peaking filter is the identity; skipping it keeps pinned bands past Nyquist out of the maths.
    if (g !== 0) db += peakingResponseDb(EQ_BANDS_HZ[j]!, g, hz, sampleRate);
  }
  return db;
}

/**
 * BiquadFilterNode clamps its frequency to Nyquist, where a peaking filter is the identity, so the
 * model and the real filter disagree and the solve goes singular. Just below, every peaking filter
 * is still pinned back to 0 dB at Nyquist, so a band there is a narrow spike rather than the broad
 * lift the curve draws. Bands in the top tenth stay at 0 dB (8k and 16k at 16 kHz, 16k at 22.05 or
 * 32 kHz); 44.1 and 48 kHz put 16k at 0.73 and 0.67, so they keep every band.
 */
const NYQUIST_SAFE_SHARE = 0.9;

/** Indices of the bands the solve may move at `sampleRate`. */
function solvableBands(sampleRate: number): number[] {
  const limit = (sampleRate / 2) * NYQUIST_SAFE_SHARE;
  return EQ_BANDS_HZ.flatMap((hz, i) => (hz < limit ? [i] : []));
}

/** Swaps the largest remaining entry of `col` onto the diagonal; false when the column is all zero. */
function pivotColumn(m: number[][], col: number): boolean {
  let pivot = col;
  for (let r = col + 1; r < m.length; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
  if (Math.abs(m[pivot]![col]!) < 1e-9) return false;
  [m[col], m[pivot]] = [m[pivot]!, m[col]!];
  return true;
}

/** Gaussian elimination with partial pivoting; null when the system is singular. */
function solveLinear(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length;
  const m = matrix.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    if (!pivotColumn(m, col)) return null;
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let k = col; k <= n; k++) m[r]![k]! -= f * m[col]![k]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i]![n]!;
    for (let k = i + 1; k < n; k++) s -= m[i]![k]! * x[k]!;
    x[i] = s / m[i]![i]!;
  }
  return x;
}

/** How much the center of each band in `bands` moves per dB on each filter in `bands`, around the current gains. */
function interactionMatrix(gains: readonly number[], bands: readonly number[], sampleRate: number): number[][] {
  return bands.map((i) =>
    bands.map((j) => {
      const up = peakingResponseDb(EQ_BANDS_HZ[j]!, gains[j]! + STEP_DB, EQ_BANDS_HZ[i]!, sampleRate);
      const down = peakingResponseDb(EQ_BANDS_HZ[j]!, gains[j]! - STEP_DB, EQ_BANDS_HZ[i]!, sampleRate);
      return (up - down) / (2 * STEP_DB);
    }),
  );
}

const clampFilterGain = (g: number) => Math.min(FILTER_GAIN_LIMIT_DB, Math.max(-FILTER_GAIN_LIMIT_DB, g));

/**
 * Filter gains whose summed response hits `curve` at every band center below the Nyquist margin.
 * Bands past it, and a flat curve, stay exactly 0.
 */
export function solveFilterGains(curve: readonly number[], sampleRate: number): number[] {
  const bands = solvableBands(sampleRate);
  const start = EQ_BANDS_HZ.map(() => 0);
  for (const i of bands) start[i] = curve[i] ?? 0;
  if (start.every((g) => g === 0)) return start;
  const gains = [...start];
  for (let pass = 0; pass < SOLVE_PASSES; pass++) {
    const residual = bands.map((i) => (curve[i] ?? 0) - eqResponseDb(gains, EQ_BANDS_HZ[i]!, sampleRate));
    const step = solveLinear(interactionMatrix(gains, bands, sampleRate), residual);
    if (!step) break;
    bands.forEach((i, k) => (gains[i] = clampFilterGain(gains[i]! + step[k]!)));
  }
  // Never expected once Nyquist bands are pinned, but a non-finite gain would silence the chain.
  return gains.every(Number.isFinite) ? gains : start;
}
