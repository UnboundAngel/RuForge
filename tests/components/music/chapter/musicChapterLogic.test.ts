import { describe, expect, it } from "vitest";
import { chapterStops, chapterVisible } from "../../../../src/components/music/chapter/musicChapterLogic";

describe("chapterStops", () => {
  it("starts at Find something on an empty library", () => {
    expect(chapterStops({ trackCount: 0, explored: false, listened: false })).toEqual(["current", "todo", "todo"]);
  });

  it("moves to Save it once Explore was opened", () => {
    expect(chapterStops({ trackCount: 0, explored: true, listened: false })).toEqual(["done", "current", "todo"]);
  });

  it("pre-checks the first two when songs already exist", () => {
    expect(chapterStops({ trackCount: 12, explored: false, listened: false })).toEqual(["done", "done", "current"]);
  });

  it("finishes after the first listen", () => {
    expect(chapterStops({ trackCount: 3, explored: true, listened: true })).toEqual(["done", "done", "done"]);
  });
});

describe("chapterVisible", () => {
  it("shows for a new chapter that has not played", () => {
    expect(chapterVisible({ chapter: "new", hasPlayed: false, finishing: false })).toBe(true);
  });

  it("hides when songs were already played, dismissed or done", () => {
    expect(chapterVisible({ chapter: "new", hasPlayed: true, finishing: false })).toBe(false);
    expect(chapterVisible({ chapter: "dismissed", hasPlayed: false, finishing: false })).toBe(false);
    expect(chapterVisible({ chapter: "done", hasPlayed: true, finishing: false })).toBe(false);
  });

  it("stays through the finishing flourish", () => {
    expect(chapterVisible({ chapter: "new", hasPlayed: true, finishing: true })).toBe(true);
  });
});
