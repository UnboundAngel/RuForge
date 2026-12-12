/**
 * How much louder or quieter the equalizer makes things, so the original can be played back at the
 * same level. Louder always sounds better, and a bypass that is 2 dB quieter makes any curve win.
 * Like auto-gain in other equalizers this is an estimate from the curve, not a live meter: pink
 * noise (equal energy per octave, close to the long-term spectrum of most music) weighted the way
 * LUFS weights it, so lows count less and the presence range a little more.
 */

import { FLAT_GAINS, type EqRenderState } from "./eqPresets";
import { eqResponseDb, solveFilterGains } from "./eqSolve";

const SAMPLE_RATE = 48000;
const POINTS_PER_OCTAVE = 6;
const LOW_HZ = 20;
const HIGH_HZ = 20000;
/** K-weighting: the RLB high-pass corner and the +4 dB shelf that starts around 1.5 kHz. */
const RLB_CORNER_HZ = 38;
const SHELF_DB = 4;
const SHELF_HZ = 1500;
/** Chromium's compressor makeup gain on pink noise at -14 dB RMS, measured before the trim. */
const NIGHT_COMPRESSOR_DB = 0.7;
/**
 * Applied right after the compressor. With the makeup gain above, a typical -18 dB mix level stays
 * put, loud passages come out about 1.8 dB down and quiet ones about 1.8 dB up.
 */
export const NIGHT_TRIM_DB = -2.5;
const NIGHT_NET_DB = NIGHT_COMPRESSOR_DB + NIGHT_TRIM_DB;

const dbToPower = (db: number) => 10 ** (db / 10);

function kWeightPower(hz: number): number {
  const highPass = hz ** 4 / (hz ** 4 + RLB_CORNER_HZ ** 4);
  const shelf = dbToPower(SHELF_DB / (1 + (SHELF_HZ / hz) ** 2));
  return highPass * shelf;
}

const FREQS: readonly number[] = (() => {
  const steps = Math.round(Math.log2(HIGH_HZ / LOW_HZ) * POINTS_PER_OCTAVE);
  return Array.from({ length: steps + 1 }, (_, i) => LOW_HZ * 2 ** (i / POINTS_PER_OCTAVE));
})();
const WEIGHTS = FREQS.map(kWeightPower);
const WEIGHT_SUM = WEIGHTS.reduce((a, b) => a + b, 0);

/** Loudness change in dB of `state` against the untouched signal. */
export function eqLoudnessDb(state: EqRenderState): number {
  const filterGains = state.gains.some((g) => g !== 0) ? solveFilterGains(state.gains, SAMPLE_RATE) : null;
  let power = 0;
  FREQS.forEach((hz, i) => {
    const db = filterGains ? eqResponseDb(filterGains, hz, SAMPLE_RATE) : 0;
    power += WEIGHTS[i]! * dbToPower(db);
  });
  const curveDb = 10 * Math.log10(power / WEIGHT_SUM);
  return state.preampDb + curveDb + (state.compress ? NIGHT_NET_DB : 0);
}

/**
 * What plays while comparing: the original, moved to the equalizer's loudness. When that means
 * turning it up, the limiter stays on, the same one the equalized sound goes through.
 */
export function eqCompareState(state: EqRenderState): EqRenderState {
  const preampDb = Math.round(eqLoudnessDb(state) * 10) / 10;
  return { gains: FLAT_GAINS, preampDb, compress: false, limit: preampDb > 0 };
}
