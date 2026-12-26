import { describe, expect, it } from "vitest";
import { buildLevelingCurve, curveGainAt, fileGainDb, TARGET_LUFS, type LoudnessProfile } from "../../../src/playback/loudness/levelingCurve";

const toDb = (linear: number) => 20 * Math.log10(linear);

function profile(segments: [lufs: number, seconds: number][], over: Partial<LoudnessProfile> = {}): LoudnessProfile {
  const shortTerm: number[] = [];
  for (const [lufs, sec] of segments) for (let i = 0; i < sec * 2; i++) shortTerm.push(lufs * 10);
  return { v: 1, integrated: -14, lra: 0, truePeak: -3, step: 0.5, shortTerm, momentaryMax: [...shortTerm], ...over };
}

describe("fileGainDb", () => {
  it("cuts loud files to target", () => {
    expect(fileGainDb(profile([[-9, 10]], { integrated: -9 }))).toBeCloseTo(TARGET_LUFS + 9);
  });

  it("holds boosts under the true-peak ceiling", () => {
    expect(fileGainDb(profile([[-30, 10]], { integrated: -30, truePeak: -4 }))).toBeCloseTo(3);
  });
});

describe("buildLevelingCurve", () => {
  it("is a single gain when dynamic leveling is off", () => {
    const c = buildLevelingCurve(profile([[-20, 30]], { integrated: -20 }), false);
    expect(c.gainDb.length).toBe(1);
    expect(toDb(curveGainAt(c, 12))).toBeCloseTo(2, 1);
  });

  it("pulls a loud stretch toward the quiet one", () => {
    const p = profile([[-24, 60], [-8, 60], [-24, 60]], { integrated: -12 });
    const c = buildLevelingCurve(p, true);
    const quiet = -24 + toDb(curveGainAt(c, 30));
    const loud = -8 + toDb(curveGainAt(c, 90));
    expect(Math.abs(loud - quiet)).toBeLessThan(6);
    expect(loud).toBeLessThanOrEqual(TARGET_LUFS + 7 + 0.01);
  });

  it("does not boost silence", () => {
    const p = profile([[-20, 20], [-90, 20], [-20, 20]], { integrated: -20 });
    const c = buildLevelingCurve(p, true);
    expect(toDb(curveGainAt(c, 30))).toBeCloseTo(toDb(curveGainAt(c, 10)), 0);
  });

  it("cuts ahead of a short burst", () => {
    const p = profile([[-20, 30], [-5, 1], [-20, 30]], { integrated: -19 });
    const c = buildLevelingCurve(p, true);
    expect(-5 + toDb(curveGainAt(c, 30.2))).toBeLessThanOrEqual(TARGET_LUFS + 7 + 0.01);
  });
});
