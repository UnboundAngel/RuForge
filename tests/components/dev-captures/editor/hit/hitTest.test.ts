import { describe, expect, it } from "vitest";
import type { InkPoint, Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { buildGrid, markBounds } from "../../../../../src/components/dev-captures/editor/hit/gridIndex";
import { hitAll, hitMark, hitTop, marksInBox } from "../../../../../src/components/dev-captures/editor/hit/hitTest";

const base = { seed: 1, color: "red", width: "m", hand: true } as const;
const U = 1;
const SLOP = 6;
const rect = (id: string, fill: boolean): Mark => ({ ...base, id, kind: "rect", x: 100, y: 100, w: 200, h: 100, fill });
const ellipse = (fill: boolean): Mark => ({ ...base, id: "e", kind: "ellipse", cx: 500, cy: 500, rx: 80, ry: 40, fill });
const arrow: Mark = { ...base, id: "a", kind: "arrow", a: { x: 0, y: 800 }, b: { x: 400, y: 800 }, bend: 100 };
const text: Mark = { ...base, id: "t", kind: "text", x: 600, y: 100, wrap: null, text: "hello", bg: false };
const zigzag: InkPoint[] = Array.from({ length: 2000 }, (_, i) => [i, 1000 + (i % 40), 0.5]);
const pen: Mark = { ...base, id: "p", kind: "pen", pts: zigzag, sim: true };

describe("hitTest", () => {
  it("outline rects hit on the border only; filled rects hit inside", () => {
    expect(hitMark(rect("r", false), 100, 150, SLOP, U)).toBe(true);
    expect(hitMark(rect("r", false), 200, 150, SLOP, U)).toBe(false);
    expect(hitMark(rect("r", true), 200, 150, SLOP, U)).toBe(true);
    expect(hitMark(rect("r", true), 310, 150, SLOP, U)).toBe(false);
  });

  it("ellipse border and fill", () => {
    expect(hitMark(ellipse(false), 580, 500, SLOP, U)).toBe(true);
    expect(hitMark(ellipse(false), 500, 500, SLOP, U)).toBe(false);
    expect(hitMark(ellipse(true), 500, 500, SLOP, U)).toBe(true);
  });

  it("curved arrow hits on the arc, not on the chord", () => {
    expect(hitMark(arrow, 200, 900, SLOP, U)).toBe(true);
    expect(hitMark(arrow, 200, 800, SLOP, U)).toBe(false);
  });

  it("tolerance is max(half ink, slop)", () => {
    const line: Mark = { ...base, id: "l", width: "xl", kind: "line", a: { x: 0, y: 0 }, b: { x: 100, y: 0 } };
    expect(hitMark(line, 50, 4.9, 1, U)).toBe(true);
    expect(hitMark(line, 50, 5.1, 1, U)).toBe(false);
    expect(hitMark(line, 50, 9, 10, U)).toBe(true);
  });

  it("topmost wins; eraser collects all; marquee by bounds in z order", () => {
    const under = rect("under", true);
    const over = rect("over", true);
    const grid = buildGrid([under, over, ellipse(true), arrow, text, pen], U);
    expect(hitTop(grid, 150, 150, SLOP)?.id).toBe("over");
    expect(hitTop(grid, 5000, 5000, SLOP)).toBeNull();
    expect(hitTop(grid, 610, 110, SLOP)?.id).toBe("t");
    const out = new Set<string>();
    hitAll(grid, 150, 150, SLOP, out);
    hitAll(grid, 500, 500, SLOP, out);
    expect([...out].sort()).toEqual(["e", "over", "under"]);
    expect(marksInBox(grid, { x: 0, y: 0, w: 450, h: 450 }).map((m) => m.id)).toEqual(["under", "over"]);
  });

  it("bounds include the ink width", () => {
    const b = markBounds(rect("b", false), U);
    [b.x, b.y, b.w, b.h].forEach((v, i) => expect(v).toBeCloseTo([98, 98, 204, 104][i], 9));
  });

  it("bench: hover over a 200-mark doc of 2000-point strokes stays far under a frame", () => {
    const marks: Mark[] = Array.from({ length: 200 }, (_, i) => ({ ...pen, id: `p${i}`, pts: zigzag.map(([x, y, p]) => [x, y + i * 3, p] as InkPoint) }));
    let t = performance.now();
    const grid = buildGrid(marks, U);
    const buildMs = performance.now() - t;
    const N = 2000;
    t = performance.now();
    for (let i = 0; i < N; i++) hitTop(grid, (i * 7) % 2000, 1000 + (i % 700), SLOP);
    const perMove = (performance.now() - t) / N;
    console.info(`[bench] grid build 200x2000pt: ${buildMs.toFixed(1)} ms; hitTop per move: ${(perMove * 1000).toFixed(1)} us`);
    expect(perMove).toBeLessThan(1);
    for (let i = 0; i < 300; i++) {
      const [x, y] = [(i * 13) % 2000, 990 + ((i * 7) % 660)];
      const brute = marks.filter((m) => hitMark(m, x, y, SLOP, U)).pop() ?? null;
      expect(hitTop(grid, x, y, SLOP)).toBe(brute);
    }
  });
});
