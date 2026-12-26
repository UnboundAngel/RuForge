import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { InkPoint, Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { drawMark, type Ctx2D } from "../../../../../src/components/dev-captures/editor/render/drawMark";
import { handOutline, penOutline } from "../../../../../src/components/dev-captures/editor/render/strokeOutline";

/** Node has no canvas: these stubs count path verbs so the bench measures the JS side of a draw (outline + path build), not rasterizing. */
class PathStub {
  ops = 0;
  moveTo() { this.ops++; }
  lineTo() { this.ops++; }
  quadraticCurveTo() { this.ops++; }
  closePath() { this.ops++; }
}
const ctx = { fill() {}, stroke() {} } as unknown as Ctx2D;
const g = globalThis as { Path2D?: unknown };
const saved = g.Path2D;
beforeAll(() => { g.Path2D = PathStub; });
afterAll(() => { g.Path2D = saved; });

const pts: InkPoint[] = Array.from({ length: 2000 }, (_, i) => [i * 1.5 + Math.sin(i / 9) * 20, 300 + Math.cos(i / 13) * 120, 0.5]);
const base = { color: "red", width: "m", hand: true } as const;
const square = [[0, 0], [400, 0], [400, 300], [0, 300]];

function p95(fn: () => void, n = 200): number {
  for (let i = 0; i < 20; i++) fn();
  const t: number[] = [];
  for (let i = 0; i < n; i++) {
    const s = performance.now();
    fn();
    t.push(performance.now() - s);
  }
  return t.sort((a, b) => a - b)[Math.floor(n * 0.95)];
}

describe("strokeOutline", () => {
  it("hand-drawn shapes are deterministic per seed and differ across seeds", () => {
    const one = handOutline(square, 42, 4, 1, { closed: true });
    expect(handOutline(square, 42, 4, 1, { closed: true })).toEqual(one);
    expect(handOutline(square, 43, 4, 1, { closed: true })).not.toEqual(one);
    expect(one.length).toBeGreaterThan(20);
    expect(handOutline([[5, 5]], 1, 4, 1).length).toBeGreaterThan(0);
  });

  it("closed shapes go all the way round from a seeded start", () => {
    const xs = handOutline(square, 42, 0.01, 1, { closed: true }).map(([x]) => x);
    expect(Math.min(...xs)).toBeLessThan(2);
    expect(Math.max(...xs)).toBeGreaterThan(398);
  });

  it("jitter stays within 1.5u of the true path", () => {
    const line = [[0, 0], [1000, 0]];
    const out = handOutline(line, 9, 0.01, 1);
    for (const [, y] of out) expect(Math.abs(y)).toBeLessThan(1.5 + 0.02);
  });

  it("bench: 2000-point stroke, live frame and committed draw", () => {
    const live = p95(() => drawMark(ctx, { ...base, id: "l", seed: 1, kind: "pen", pts, sim: true }, 1, true));
    const outline = p95(() => penOutline(pts, 4, true, true));
    const marks: Mark[] = Array.from({ length: 200 }, (_, i) => ({ ...base, id: `m${i}`, seed: i, kind: "pen", pts, sim: true }));
    let s = performance.now();
    for (const m of marks) drawMark(ctx, m, 1);
    const coldCommit = performance.now() - s;
    s = performance.now();
    for (const m of marks) drawMark(ctx, m, 1);
    const warmCommit = performance.now() - s;
    console.info(
      `[bench] penOutline 2000pt p95 ${outline.toFixed(3)} ms; live drawMark 2000pt p95 ${live.toFixed(3)} ms; ` +
        `200 marks first draw ${coldCommit.toFixed(1)} ms, cached redraw ${warmCommit.toFixed(2)} ms`,
    );
    expect(live).toBeLessThan(2);
  });
});
