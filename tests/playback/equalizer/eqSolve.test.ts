import { describe, expect, it } from "vitest";
import { EQ_BANDS_HZ, EQ_LEVELS, EQ_PRESETS, eqCurveOf, DEFAULT_EQUALIZER } from "../../../src/playback/equalizer/eqPresets";
import { eqResponseDb, solveFilterGains } from "../../../src/playback/equalizer/eqSolve";

const RATES = [44100, 48000];

function peakDb(gains: readonly number[], rate: number): number {
  let max = -Infinity;
  for (let hz = 20; hz < 20000; hz *= 1.02) max = Math.max(max, eqResponseDb(gains, hz, rate));
  return max;
}

describe("filter gain solve", () => {
  it("keeps flat exactly flat", () => {
    expect(solveFilterGains(new Array(10).fill(0), 48000)).toEqual(new Array(10).fill(0));
  });

  it("lands every preset at every level on its drawn dots", () => {
    for (const rate of RATES) {
      for (const preset of EQ_PRESETS) {
        for (let level = 0; level < EQ_LEVELS.length; level++) {
          const curve = eqCurveOf({ ...DEFAULT_EQUALIZER, preset: preset.id, level });
          const gains = solveFilterGains(curve, rate);
          EQ_BANDS_HZ.forEach((hz, i) => expect(eqResponseDb(gains, hz, rate)).toBeCloseTo(curve[i]!, 1));
        }
      }
    }
  });

  it("never peaks far above the biggest drawn boost, so the preamp cut still covers it", () => {
    for (const preset of EQ_PRESETS) {
      const curve = eqCurveOf({ ...DEFAULT_EQUALIZER, preset: preset.id, level: 3 });
      expect(peakDb(solveFilterGains(curve, 48000), 48000)).toBeLessThan(Math.max(0, ...curve) + 0.5);
    }
  });

  it("does not boost the low mids for Bass Booster", () => {
    const curve = eqCurveOf({ ...DEFAULT_EQUALIZER, preset: "bass-booster" });
    const gains = solveFilterGains(curve, 48000);
    expect(eqResponseDb(gains, 250, 48000)).toBeLessThan(0.5);
    expect(eqResponseDb(gains, 400, 48000)).toBeLessThan(0.5);
  });

  it("pins bands near Nyquist to 0 dB and lands the rest at every rate", () => {
    const pinnedAt: Record<number, number[]> = { 16000: [8, 9], 22050: [9], 32000: [9], 44100: [], 48000: [] };
    for (const [rate, pinned] of Object.entries(pinnedAt).map(([r, p]) => [Number(r), p] as const)) {
      for (const preset of EQ_PRESETS) {
        const curve = eqCurveOf({ ...DEFAULT_EQUALIZER, preset: preset.id, level: 3 });
        const gains = solveFilterGains(curve, rate);
        for (const g of gains) expect(Number.isFinite(g) && Math.abs(g) <= 24).toBe(true);
        for (const i of pinned) expect(gains[i]).toBe(0);
        EQ_BANDS_HZ.forEach((hz, i) => {
          if (pinned.includes(i)) return;
          expect(Math.abs(eqResponseDb(gains, hz, rate) - curve[i]!), `${preset.id} ${hz} Hz at ${rate}`).toBeLessThan(0.5);
        });
      }
    }
  });

  it("handles the steepest custom zigzag", () => {
    const zigzag = EQ_BANDS_HZ.map((_, i) => (i % 2 ? 12 : -12));
    const gains = solveFilterGains(zigzag, 48000);
    EQ_BANDS_HZ.forEach((hz, i) => expect(eqResponseDb(gains, hz, 48000)).toBeCloseTo(zigzag[i]!, 0));
  });
});
