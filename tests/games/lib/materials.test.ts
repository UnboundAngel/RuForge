import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseMaterials } from "../../../src/games/lib/materials";
import {
  getMaterials,
  resetMaterials,
  setMaterials,
  tickMaterial,
  untickMaterial,
  videoKeyFor,
} from "../../../src/games/lib/materialsStore";

describe("parseMaterials", () => {
  it("matches quantity forms Item x64, 64x Item, x64, and trailing xN", () => {
    const rows = parseMaterials(
      ["Wood x64", "64x Stone", "x128", "Iron Ingots ×32", "Just a note"].join("\n"),
    );
    expect(rows.map((r) => r.label)).toEqual(["Wood x64", "64x Stone", "x128", "Iron Ingots ×32"]);
    expect(rows.every((r) => r.done === false)).toBe(true);
  });

  it("returns zero rows for chapters-only descriptions", () => {
    const desc = [
      "0:00 Intro",
      "1:15 Setup",
      "4:30 Fight",
      "8:00 Loot",
      "12:00 Outro",
    ].join("\n");
    expect(parseMaterials(desc)).toEqual([]);
  });

  it("takes lines under a materials heading until blank or unrelated heading", () => {
    const rows = parseMaterials(
      [
        "Thanks for watching",
        "",
        "Materials:",
        "Wood plank",
        "Stone brick",
        "",
        "Links:",
        "Discord invite",
        "https://example.com/x",
      ].join("\n"),
    );
    expect(rows.map((r) => r.label)).toEqual(["Wood plank", "Stone brick"]);
  });

  it("strips leading bullets and numbered markers", () => {
    const rows = parseMaterials(
      ["- Wood x16", "* Stone x8", "• Iron x4", "1. Gold x2", "2) Copper x1"].join("\n"),
    );
    expect(rows.map((r) => r.label)).toEqual([
      "Wood x16",
      "Stone x8",
      "Iron x4",
      "Gold x2",
      "Copper x1",
    ]);
  });

  it("caps at 40 rows", () => {
    const lines = Array.from({ length: 50 }, (_, i) => `Item${i} x${i + 1}`);
    expect(parseMaterials(lines.join("\n"))).toHaveLength(40);
  });

  it("attaches a timestamp on a qualifying line as seconds", () => {
    const rows = parseMaterials("2:30 Wood x64\nNo quantity here");
    expect(rows).toHaveLength(1);
    expect(rows[0].label).toBe("Wood x64");
    expect(rows[0].seconds).toBe(150);
  });

  it("never qualifies a timestamp-alone line", () => {
    const rows = parseMaterials(
      ["Materials:", "0:00", "1:15 -", "Wood plank", "2:00 Cobble"].join("\n"),
    );
    expect(rows.map((r) => r.label)).toEqual(["Wood plank", "Cobble"]);
    expect(rows[1].seconds).toBe(120);
  });
});

describe("materialsStore", () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
      clear: () => void store.clear(),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("ticks and unticks in LIFO order", () => {
    setMaterials("vid1", [
      { id: "m0", label: "A", done: false },
      { id: "m1", label: "B", done: false },
      { id: "m2", label: "C", done: false },
    ]);
    expect(tickMaterial("vid1")).toBe("m0");
    expect(tickMaterial("vid1")).toBe("m1");
    expect(getMaterials("vid1")?.items.map((i) => i.done)).toEqual([true, true, false]);
    expect(untickMaterial("vid1")).toBe("m1");
    expect(untickMaterial("vid1")).toBe("m0");
    expect(untickMaterial("vid1")).toBeNull();
    expect(getMaterials("vid1")?.items.every((i) => !i.done)).toBe(true);
  });

  it("reset clears the stored entry", () => {
    setMaterials("vid1", [{ id: "m0", label: "A", done: true }], true);
    expect(getMaterials("vid1")?.edited).toBe(true);
    resetMaterials("vid1");
    expect(getMaterials("vid1")).toBeNull();
  });

  it("videoKeyFor prefers sourceId, then sourceUrl id, then path hash", () => {
    expect(videoKeyFor({ path: "C:\\a.mp4", sourceId: "dQw4w9WgXcQ" })).toBe("dQw4w9WgXcQ");
    expect(
      videoKeyFor({
        path: "C:\\a.mp4",
        sourceId: null,
        sourceUrl: "https://youtu.be/dQw4w9WgXcQ",
      }),
    ).toBe("dQw4w9WgXcQ");
    const a = videoKeyFor({ path: "C:\\Videos\\clip.mp4", sourceId: null, sourceUrl: null });
    const b = videoKeyFor({ path: "C:/Videos/clip.mp4", sourceId: null, sourceUrl: null });
    expect(a).toMatch(/^path:[0-9a-f]+$/);
    expect(a).toBe(b);
  });
});
