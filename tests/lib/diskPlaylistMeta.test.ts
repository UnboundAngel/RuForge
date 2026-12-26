import { describe, expect, it } from "vitest";
import { applyCustomOrder } from "../../src/lib/diskPlaylistMeta";
import { pathBaseName } from "../../src/lib/pathKey";

const f = (name: string) => ({ path: `D:\\Playlists\\mc farms\\${name}` });

describe("applyCustomOrder", () => {
  it("puts listed files first, in the saved order", () => {
    const out = applyCustomOrder([f("a.mp4"), f("b.mp4"), f("c.mp4")], ["c.mp4", "a.mp4", "b.mp4"]);
    expect(out.map((x) => pathBaseName(x.path))).toEqual(["c.mp4", "a.mp4", "b.mp4"]);
  });

  it("appends files the order does not know, keeping their scan order", () => {
    const out = applyCustomOrder(
      [f("a.mp4"), f("new1.mp4"), f("b.mp4"), f("new2.mp4")],
      ["b.mp4", "a.mp4"],
    );
    expect(out.map((x) => pathBaseName(x.path))).toEqual(["b.mp4", "a.mp4", "new1.mp4", "new2.mp4"]);
  });

  it("ignores names whose file is gone", () => {
    const out = applyCustomOrder([f("a.mp4"), f("b.mp4")], ["zzz.mp4", "b.mp4", "a.mp4"]);
    expect(out.map((x) => pathBaseName(x.path))).toEqual(["b.mp4", "a.mp4"]);
  });

  it("returns the input untouched with no saved order", () => {
    const items = [f("a.mp4"), f("b.mp4")];
    expect(applyCustomOrder(items, [])).toBe(items);
  });

  it("matches Windows file names without regard to case", () => {
    const out = applyCustomOrder([f("A.mp4"), f("B.mp4")], ["b.mp4", "a.mp4"]);
    expect(out.map((x) => pathBaseName(x.path))).toEqual(["B.mp4", "A.mp4"]);
  });

  it("keeps Linux names that differ only in case apart", () => {
    const linux = (name: string) => ({ path: `/home/u/Playlists/mix/${name}` });
    const out = applyCustomOrder([linux("a.mp4"), linux("A.mp4"), linux("b.mp4")], ["b.mp4", "A.mp4", "a.mp4"]);
    expect(out.map((x) => pathBaseName(x.path))).toEqual(["b.mp4", "A.mp4", "a.mp4"]);
  });
});
