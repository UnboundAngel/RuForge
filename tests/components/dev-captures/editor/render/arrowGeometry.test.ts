import { describe, expect, it } from "vitest";
import { arcPoint, arrowArc, arrowGeometry, bendFromPoint, bendPoint } from "../../../../../src/components/dev-captures/editor/render/arrowGeometry";

const a = { x: 0, y: 0 };
const b = { x: 100, y: 0 };
const angleOf = (p: { x: number; y: number }) => Math.atan2(b.y - p.y, b.x - p.x);
const closeTo = (p: { x: number; y: number }, q: { x: number; y: number }) => {
  expect(p.x).toBeCloseTo(q.x, 6);
  expect(p.y).toBeCloseTo(q.y, 6);
};

describe("arrowGeometry", () => {
  it("is straight under half a px of bend, head aimed along the chord", () => {
    expect(arrowArc(a, b, 0.4)).toBeNull();
    const g = arrowGeometry(a, b, 0, 4, 1);
    expect(g.len).toBe(100);
    expect(g.left.x).toBeLessThan(100);
    expect(g.left.y).toBeCloseTo(-g.right.y, 9);
    expect(Math.abs(angleOf(g.left))).toBeCloseTo((28 * Math.PI) / 180, 9);
  });

  it("arc passes through a, the bend point and b, for both bend signs and past a half circle", () => {
    for (const bend of [30, -30, 80, -120]) {
      const arc = arrowArc(a, b, bend);
      expect(arc).not.toBeNull();
      if (!arc) continue;
      closeTo(arcPoint(arc, 0), a);
      closeTo(arcPoint(arc, 0.5), bendPoint(a, b, bend));
      closeTo(arcPoint(arc, 1), b);
    }
  });

  it("head follows the arc tangent at the tip", () => {
    const bend = 40;
    const g = arrowGeometry(a, b, bend, 4, 1);
    const arc = g.arc;
    if (!arc) throw new Error("expected a curve");
    const before = arcPoint(arc, 0.999);
    const travel = Math.atan2(b.y - before.y, b.x - before.x);
    const mid = { x: (g.left.x + g.right.x) / 2, y: (g.left.y + g.right.y) / 2 };
    expect(angleOf(mid)).toBeCloseTo(travel, 2);
    expect(g.len).toBeGreaterThan(100);
  });

  it("head length clamps to 3w, at least 10u, at most 0.35 of the shaft", () => {
    const len = (shaft: number, w: number, u: number) => {
      const g = arrowGeometry(a, { x: shaft, y: 0 }, 0, w, u);
      return Math.hypot(shaft - g.left.x, g.left.y);
    };
    expect(len(1000, 8, 1)).toBeCloseTo(24, 9);
    expect(len(1000, 2, 2)).toBeCloseTo(20, 9);
    expect(len(40, 8, 1)).toBeCloseTo(14, 9);
  });

  it("bendFromPoint inverts bendPoint", () => {
    const c = { x: 37, y: -12 };
    for (const bend of [-50, 0, 22.5]) expect(bendFromPoint(a, c, bendPoint(a, c, bend))).toBeCloseTo(bend, 9);
  });
});
