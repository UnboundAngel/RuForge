import { describe, expect, it } from "vitest";
import { DEFAULT_EQUALIZER } from "../../../src/playback/equalizer/eqPresets";
import { eqProfileFor, normalizeEqualizerProfiles } from "../../../src/playback/equalizer/eqProfiles";

const BASS = { ...DEFAULT_EQUALIZER, enabled: true, preset: "bass-booster" as const, level: 2 };
const VOCAL = { ...DEFAULT_EQUALIZER, enabled: true, preset: "vocal-booster" as const, level: 1 };

describe("normalizeEqualizerProfiles", () => {
  it("seeds both modes from the 0.12.0 single equalizer", () => {
    const p = normalizeEqualizerProfiles(undefined, BASS);
    expect(p.videos).toEqual(BASS);
    expect(p.music).toEqual(BASS);
  });

  it("keeps each saved mode and ignores the old key once profiles exist", () => {
    const p = normalizeEqualizerProfiles({ videos: VOCAL, music: BASS }, DEFAULT_EQUALIZER);
    expect(p.videos).toEqual(VOCAL);
    expect(p.music).toEqual(BASS);
  });

  it("fills a missing mode from the old key and repairs a broken one", () => {
    const p = normalizeEqualizerProfiles({ music: { preset: "nope", level: 99 } }, VOCAL);
    expect(p.videos).toEqual(VOCAL);
    expect(p.music.preset).toBe("flat");
  });

  it("starts flat and off with nothing saved", () => {
    expect(normalizeEqualizerProfiles(null, undefined)).toEqual({ videos: DEFAULT_EQUALIZER, music: DEFAULT_EQUALIZER });
  });
});

describe("eqProfileFor", () => {
  it("follows what is playing over the mode you are browsing", () => {
    expect(eqProfileFor("C:/m/song.mp3", "default")).toBe("music");
    expect(eqProfileFor("C:/v/clip.mp4", "music")).toBe("videos");
  });

  it("falls back to the mode when nothing plays", () => {
    expect(eqProfileFor(null, "music")).toBe("music");
    expect(eqProfileFor(undefined, "default")).toBe("videos");
  });
});
