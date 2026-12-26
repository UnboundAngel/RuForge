import { describe, expect, it, vi } from "vitest";
import { applyEqualizer, isEqualizerEnabled, onEqualizerChange } from "../../../src/playback/equalizer/eqChain";
import {
  DEFAULT_EQUALIZER,
  EQ_BAND_COUNT,
  EQ_PRESETS,
  eqPreampDb,
  eqRenderState,
  eqShapesSound,
  normalizeEqualizer,
} from "../../../src/playback/equalizer/eqPresets";
import { isStyleSafeSource } from "../../../src/playback/equalizer/eqSafeSource";

describe("presets", () => {
  it("every curve has 10 bands inside +-12 dB and ids are unique", () => {
    expect(new Set(EQ_PRESETS.map((p) => p.id)).size).toBe(EQ_PRESETS.length);
    for (const p of EQ_PRESETS) {
      expect(p.gains).toHaveLength(EQ_BAND_COUNT);
      for (const g of p.gains) expect(Math.abs(g)).toBeLessThanOrEqual(12);
    }
  });

  it("only Night Mode compresses", () => {
    expect(EQ_PRESETS.filter((p) => p.compress).map((p) => p.id)).toEqual(["night-mode"]);
  });
});

describe("preamp", () => {
  it("cuts by a third of the largest boost", () => {
    expect(eqPreampDb([0, 3, 6, -2, 0, 0, 0, 0, 0, 1])).toBeCloseTo(-2);
  });
  it("never leaves the limiter more than 5 dB to absorb", () => {
    expect(eqPreampDb([7.5, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBeCloseTo(-2.5);
    expect(eqPreampDb([9, 0, 0, 0, 0, 0, 0, 0, 0, 0])).toBeCloseTo(-4);
    expect(eqPreampDb([0, 0, 0, 0, 0, 0, 0, 0, 0, 12])).toBeCloseTo(-7);
  });
  it("stays at 0 dB when nothing boosts", () => {
    expect(eqPreampDb([0, -3, -6, 0, 0, 0, 0, 0, 0, 0])).toBeCloseTo(0);
    expect(eqPreampDb([])).toBeCloseTo(0);
  });
});

describe("render state", () => {
  it("is a transparent flat state when off", () => {
    const s = eqRenderState({ ...DEFAULT_EQUALIZER, preset: "rock" });
    expect(s.limit).toBe(false);
    expect(s.compress).toBe(false);
    expect(s.preampDb).toBeCloseTo(0);
  });
  it("keeps the limiter off for an enabled Flat curve", () => {
    expect(eqRenderState({ ...DEFAULT_EQUALIZER, enabled: true }).limit).toBe(false);
  });
  it("turns on compression and the limiter for Night Mode", () => {
    const s = eqRenderState({ ...DEFAULT_EQUALIZER, enabled: true, preset: "night-mode" });
    expect(s.compress).toBe(true);
    expect(s.limit).toBe(true);
  });
  it("uses the custom curve", () => {
    const custom = [0, 0, 0, 0, 0, 0, 0, 0, 0, 8];
    const s = eqRenderState({ ...DEFAULT_EQUALIZER, enabled: true, preset: "custom", custom, level: 3 });
    expect(s.gains[9]).toBe(8);
    expect(s.preampDb).toBeCloseTo(-3);
  });
  it("pins preamp and limiter for every Bass Booster level", () => {
    const on = { ...DEFAULT_EQUALIZER, enabled: true, preset: "bass-booster" as const };
    const states = [0, 1, 2, 3].map((level) => eqRenderState({ ...on, level }));
    expect(states.map((s) => s.preampDb)).toEqual([-1, -2, -4, -7]);
    expect(states.every((s) => s.limit && !s.compress)).toBe(true);
  });
  it("keeps the limiter off for cut-only curves", () => {
    const s = eqRenderState({ ...DEFAULT_EQUALIZER, enabled: true, preset: "bass-reducer" });
    expect(s.limit).toBe(false);
    expect(s.preampDb).toBeCloseTo(0);
  });
  it("scales preset curves by level, clamped and on half-dB steps", () => {
    const on = { ...DEFAULT_EQUALIZER, enabled: true, preset: "bass-booster" as const };
    expect(eqRenderState({ ...on, level: 3 }).gains.slice(0, 4)).toEqual([12, 12, 6, 0]);
    expect(eqRenderState({ ...on, level: 0 }).gains.slice(0, 4)).toEqual([3, 3, 1.5, 0]);
    expect(eqRenderState({ ...on, preset: "r-and-b", level: 3 }).gains[1]).toBe(12);
  });
});

describe("routing", () => {
  const on = { ...DEFAULT_EQUALIZER, enabled: true };
  it("counts an enabled Flat curve as off, so nothing gets rerouted for it", () => {
    expect(eqShapesSound(eqRenderState(on))).toBe(false);
    expect(eqShapesSound(eqRenderState({ ...on, preset: "custom" }))).toBe(false);
  });
  it("counts any shaped curve or compression as on", () => {
    expect(eqShapesSound(eqRenderState({ ...on, preset: "bass-reducer" }))).toBe(true);
    expect(eqShapesSound({ ...eqRenderState(on), compress: true })).toBe(true);
  });
  it("tells listeners when going from Flat to a preset routes elements", () => {
    const flips = vi.fn();
    const off = onEqualizerChange(flips);
    applyEqualizer(on);
    expect(isEqualizerEnabled()).toBe(false);
    expect(flips).not.toHaveBeenCalled();
    applyEqualizer({ ...on, preset: "rock" });
    expect(isEqualizerEnabled()).toBe(true);
    expect(flips).toHaveBeenCalledTimes(1);
    applyEqualizer({ ...on, preset: "rock", level: 3 });
    expect(flips).toHaveBeenCalledTimes(1);
    applyEqualizer(DEFAULT_EQUALIZER);
    expect(flips).toHaveBeenCalledTimes(2);
    off();
  });
});

describe("settings normalization", () => {
  it("defaults missing or malformed values", () => {
    expect(normalizeEqualizer(undefined)).toEqual(DEFAULT_EQUALIZER);
    expect(normalizeEqualizer("nope")).toEqual(DEFAULT_EQUALIZER);
    expect(normalizeEqualizer({ enabled: "yes", preset: "nonsense" })).toEqual(DEFAULT_EQUALIZER);
  });
  it("clamps and resizes the custom curve", () => {
    const s = normalizeEqualizer({ enabled: true, preset: "custom", custom: [99, -99, "x", NaN, 3] });
    expect(s.custom).toHaveLength(10);
    expect(s.custom.slice(0, 5)).toEqual([12, -12, 0, 0, 3]);
    expect(normalizeEqualizer({ custom: new Array(30).fill(1) }).custom).toHaveLength(10);
  });
  it("keeps valid presets", () => {
    expect(normalizeEqualizer({ enabled: true, preset: "jazz" })).toMatchObject({ enabled: true, preset: "jazz" });
  });
  it("keeps valid levels and defaults the rest", () => {
    expect(normalizeEqualizer({ level: 3 }).level).toBe(3);
    expect(normalizeEqualizer({ level: 9 }).level).toBe(DEFAULT_EQUALIZER.level);
    expect(normalizeEqualizer({ level: 1.5 }).level).toBe(DEFAULT_EQUALIZER.level);
  });
});

describe("safe sources", () => {
  const page = "http://tauri.localhost";
  it("accepts local files only with crossOrigin", () => {
    expect(isStyleSafeSource("http://asset.localhost/C%3A%2Fa.mp3", "anonymous", page)).toBe(true);
    expect(isStyleSafeSource("http://asset.localhost/C%3A%2Fa.mp3", null, page)).toBe(false);
  });
  it("rejects remote streams even with crossOrigin", () => {
    expect(isStyleSafeSource("https://rr1.googlevideo.com/videoplayback", "anonymous", page)).toBe(false);
    expect(isStyleSafeSource("https://rr1.googlevideo.com/videoplayback", null, page)).toBe(false);
  });
  it("accepts blob and same-origin, rejects empty", () => {
    expect(isStyleSafeSource("blob:http://tauri.localhost/x", null, page)).toBe(true);
    expect(isStyleSafeSource("/assets/a.mp3", null, page)).toBe(true);
    expect(isStyleSafeSource("", "anonymous", page)).toBe(false);
  });
});
