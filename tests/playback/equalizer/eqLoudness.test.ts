import { describe, expect, it } from "vitest";
import { eqCompareState, eqLoudnessDb, NIGHT_TRIM_DB } from "../../../src/playback/equalizer/eqLoudness";
import {
  DEFAULT_EQUALIZER,
  FLAT_GAINS,
  FLAT_RENDER_STATE,
  type EqualizerSettings,
  eqCurveOf,
  eqCustomFrom,
  eqRenderState,
  eqResetTarget,
  eqSettingsLabel,
  normalizeEqualizer,
} from "../../../src/playback/equalizer/eqPresets";

const on = { ...DEFAULT_EQUALIZER, enabled: true };

describe("loudness estimate", () => {
  it("is zero for the untouched signal", () => {
    expect(eqLoudnessDb(FLAT_RENDER_STATE)).toBeCloseTo(0, 5);
  });

  it("counts an even boost, less the preamp", () => {
    const state = eqRenderState({ ...on, preset: "custom", custom: Array(10).fill(3) });
    expect(state.preampDb).toBeCloseTo(-1);
    expect(eqLoudnessDb(state)).toBeCloseTo(2, 0);
  });

  it("weighs bass less than the presence range", () => {
    const bass = eqLoudnessDb({ ...FLAT_RENDER_STATE, gains: [6, 6, 0, 0, 0, 0, 0, 0, 0, 0] });
    const presence = eqLoudnessDb({ ...FLAT_RENDER_STATE, gains: [0, 0, 0, 0, 0, 0, 6, 6, 0, 0] });
    expect(bass).toBeGreaterThan(0);
    expect(presence).toBeGreaterThan(bass);
  });

  it("adds Night Mode's compressor lift less its trim", () => {
    const night = eqRenderState({ ...on, preset: "night-mode" });
    expect(eqLoudnessDb(night) - eqLoudnessDb({ ...night, compress: false })).toBeCloseTo(0.7 + NIGHT_TRIM_DB);
  });
});

describe("compare state", () => {
  it("plays the original at the equalizer's loudness", () => {
    const state = eqRenderState({ ...on, preset: "custom", custom: Array(10).fill(3) });
    const compare = eqCompareState(state);
    expect(compare.gains.every((g) => g === 0)).toBe(true);
    expect(compare.compress).toBe(false);
    expect(compare.preampDb).toBeCloseTo(eqLoudnessDb(state), 1);
    expect(compare.limit).toBe(true);
  });

  it("only limits when the original has to be turned up", () => {
    const quieter = eqCompareState({ ...FLAT_RENDER_STATE, preampDb: -3 });
    expect(quieter.preampDb).toBeCloseTo(-3);
    expect(quieter.limit).toBe(false);
  });
});

describe("custom from a preset", () => {
  const curve = [1, 2, 3, 0, 0, 0, 0, 0, 0, 0];

  it("remembers the preset a drag started from, through further drags", () => {
    const first = eqCustomFrom({ ...on, preset: "bass-booster" }, curve);
    expect(first).toMatchObject({ preset: "custom", customFrom: "bass-booster", custom: curve });
    expect(eqCustomFrom(first, [...curve].reverse()).customFrom).toBe("bass-booster");
    expect(eqSettingsLabel(first)).toBe("Custom (from Bass Booster)");
  });

  it("names nothing when drawn from Flat", () => {
    const fromFlat = eqCustomFrom(on, curve);
    expect(fromFlat.customFrom).toBeNull();
    expect(eqSettingsLabel(fromFlat)).toBe("Custom");
  });

  it("a drag back onto the preset's curve stays the preset", () => {
    const max = { ...on, preset: "bass-booster", level: 3 } satisfies EqualizerSettings;
    const original = [...eqCurveOf(max)];
    expect(eqCustomFrom(max, original)).toMatchObject({ preset: "bass-booster", level: 3 });
    const edited = eqCustomFrom(max, curve);
    expect(eqCustomFrom(edited, original)).toMatchObject({ preset: "bass-booster", level: 3 });
    expect(eqCustomFrom(eqCustomFrom(on, curve), [...FLAT_GAINS]).preset).toBe("flat");
  });

  it("drags turn the equalizer on", () => {
    expect(eqCustomFrom(DEFAULT_EQUALIZER, curve).enabled).toBe(true);
  });

  it("resets a custom curve to its preset and keeps the curve for later", () => {
    const custom = eqCustomFrom({ ...on, preset: "bass-booster", level: 3 }, curve);
    const reset = eqResetTarget(custom);
    expect(reset).toMatchObject({ preset: "bass-booster", level: 3, custom: curve });
    expect(eqResetTarget(eqCustomFrom(on, curve)).preset).toBe("flat");
    expect(eqResetTarget({ ...on, preset: "bass-booster", level: 3 })).toMatchObject({ preset: "flat", level: 1 });
  });

  it("drops a stored origin that is Flat or unknown", () => {
    expect(normalizeEqualizer({ customFrom: "flat" }).customFrom).toBeNull();
    expect(normalizeEqualizer({ customFrom: "nope" }).customFrom).toBeNull();
    expect(normalizeEqualizer({ customFrom: "bass-booster" }).customFrom).toBe("bass-booster");
  });
});
