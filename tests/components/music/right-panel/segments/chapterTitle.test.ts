import { describe, expect, it } from "vitest";

import { partProgress, splitChapterTitle } from "../../../../../src/components/music/right-panel/segments/chapterTitle";

describe("splitChapterTitle", () => {
  it("splits artist and song on a spaced dash", () => {
    expect(splitChapterTitle("Dreamy - Late Night")).toEqual({ title: "Late Night", artist: "Dreamy" });
  });

  it("strips leading track numbers and timestamps", () => {
    expect(splitChapterTitle("03. Dreamy - Late Night")).toEqual({ title: "Late Night", artist: "Dreamy" });
    expect(splitChapterTitle("1:24:05 Dreamy – Late Night")).toEqual({ title: "Late Night", artist: "Dreamy" });
  });

  it("keeps titles without a separator whole", () => {
    expect(splitChapterTitle("Intro")).toEqual({ title: "Intro", artist: null });
    expect(splitChapterTitle("lo-fi beats")).toEqual({ title: "lo-fi beats", artist: null });
  });

  it("keeps the raw name when stripping would leave nothing", () => {
    expect(splitChapterTitle("01. ")).toEqual({ title: "01.", artist: null });
  });
});

describe("partProgress", () => {
  it("clamps to the part", () => {
    expect(partProgress(5, 10, 20)).toBe(0);
    expect(partProgress(15, 10, 20)).toBe(0.5);
    expect(partProgress(25, 10, 20)).toBe(1);
  });

  it("treats an empty part as done once reached", () => {
    expect(partProgress(10, 10, 10)).toBe(1);
    expect(partProgress(9, 10, 10)).toBe(0);
  });
});
