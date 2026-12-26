import { describe, expect, it } from "vitest";
import { synthCases } from "./fixtures/build";
import type { Fixture } from "./fixtures/synth";
import { recognize } from "../../../../../src/components/dev-captures/editor/recognize/recognize";
import type { Shape } from "../../../../../src/components/dev-captures/editor/recognize/types";

const real = import.meta.glob("./fixtures/real-*.json", { eager: true, import: "default" }) as Record<string, Fixture[]>;
const cases = [...synthCases(), ...Object.values(real).flat()];

const summary = (s: Shape | null) => (s ? `${s.kind}${s.kind === "arrow" && s.bend ? " curved" : ""}${s.kind === "arrow" && s.mergesPrev ? " merged" : ""}` : "null");
const wanted = (f: Fixture) => (f.expect ? `${f.expect}${f.curved ? " curved" : ""}${f.merged ? " merged" : ""}` : "null");

describe("recognize fixtures", () => {
  it.each(cases.map((f) => [f.name, f] as const))("%s", (_, f) => {
    expect(summary(recognize(f.stroke, 1, f.prev))).toBe(wanted(f));
  });

  it("has the spec's minimum counts", () => {
    const n = (pred: (f: Fixture) => boolean) => cases.filter(pred).length;
    expect(n((f) => f.expect === "circle")).toBeGreaterThanOrEqual(6);
    expect(n((f) => f.expect === "ellipse")).toBeGreaterThanOrEqual(4);
    expect(n((f) => f.expect === "rect")).toBeGreaterThanOrEqual(4);
    expect(n((f) => f.expect === "line" && !f.prev)).toBeGreaterThanOrEqual(6);
    expect(n((f) => f.expect === "arrow" && !f.curved)).toBeGreaterThanOrEqual(6);
    expect(n((f) => f.expect === "arrow" && !!f.curved)).toBeGreaterThanOrEqual(6);
    expect(n((f) => f.name.startsWith("neg-"))).toBeGreaterThanOrEqual(10);
  });
});

describe("recognize geometry", () => {
  const byName = (name: string) => cases.find((f) => f.name === name)!;

  it("screenshot 11 bends up, with the tip at the head", () => {
    const s = recognize(byName("curved-screenshot-11").stroke);
    if (s?.kind !== "arrow" || !s.bend) throw new Error(summary(s));
    expect(s.bend.y).toBeLessThan(Math.min(s.from.y, s.to.y));
    expect(Math.hypot(s.to.x - 117, s.to.y - 58)).toBeLessThan(5);
  });

  it("near-horizontal and near-vertical lines snap to the axis", () => {
    for (const name of ["line-near-h", "line-near-v"]) {
      const s = recognize(byName(name).stroke);
      if (s?.kind !== "line") throw new Error(summary(s));
      expect(s.from.x === s.to.x || s.from.y === s.to.y).toBe(true);
    }
  });

  it("short strokes stay freehand, scaled by zoom", () => {
    const tiny = byName("line-1").stroke.map(([x, y]) => [x / 40, y / 40] as const);
    expect(recognize(tiny, 1)).toBeNull();
    expect(recognize([[0, 0], [10, 0], [20, 0]], 1)).toBeNull();
    expect(recognize([[0, 0], [10, 0], [20, 0]], 2)?.kind).toBe("line");
  });

  it("recognizes a 500-point stroke in under 2 ms", () => {
    const loops = [byName("circle-1"), byName("curved-hook-1"), byName("neg-scribble-1"), byName("arrow-two-1")];
    for (const f of loops) {
      const stroke = Array.from({ length: 500 }, (_, i) => f.stroke[Math.floor((i * f.stroke.length) / 500)]);
      for (let i = 0; i < 50; i++) recognize(stroke, 1, f.prev);
      const runs = 500, t0 = performance.now();
      for (let i = 0; i < runs; i++) recognize(stroke, 1, f.prev);
      const ms = (performance.now() - t0) / runs;
      console.log(`bench ${f.name}: ${ms.toFixed(4)} ms per 500-point stroke`);
      expect(ms).toBeLessThan(2);
    }
  });
});
