import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as S from "../../../../../src/components/dev-captures/editor/doc/editorDocStore";
import { EMPTY_DOC, type Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { buildGrid } from "../../../../../src/components/dev-captures/editor/hit/gridIndex";
import { bindLiveLayer } from "../../../../../src/components/dev-captures/editor/liveLayer";
import { synthCases } from "../recognize/fixtures/build";
import { recognize } from "../../../../../src/components/dev-captures/editor/recognize/recognize";
import { progress } from "../../../../../src/components/dev-captures/editor/render/ease";
import { dragHandle, markHandles } from "../../../../../src/components/dev-captures/editor/tools/handles";
import type { Tool, ToolEnv, ToolPoint } from "../../../../../src/components/dev-captures/editor/tools/index";
import { highlightTool, penTool } from "../../../../../src/components/dev-captures/editor/tools/ink";
import { morph } from "../../../../../src/components/dev-captures/editor/snap/morph";
import { shapeToMark, type InkMark } from "../../../../../src/components/dev-captures/editor/snap/shapeMark";

type XY = readonly [number, number];
const cases = synthCases();
const fixture = (name: string) => cases.find((f) => f.name === name)!;
const pt = ([x, y]: XY): ToolPoint => ({ x, y, p: 0.5, shift: false, alt: false, taps: 1, pen: false });
const inkOf = (pts: readonly XY[]): InkMark =>
  ({ id: "s", seed: 1, color: "red", width: "m", hand: true, kind: "pen", pts: pts.map(([x, y]) => [x, y, 0.5]), sim: true });
const kinds = () => S.currentDoc().marks.map((m) => m.kind);
const draw = vi.fn();
let env: ToolEnv;

/** Draws a stroke, then holds still for `hold` ms with a frame every 50 ms, then moves by `drag` and releases. */
function stroke(tool: Tool, pts: readonly XY[], hold = 0, drag?: XY) {
  const g = tool.onDown(env, pt(pts[0]))!;
  for (const p of pts.slice(1)) g.onMove(pt(p));
  for (let t = 0; t < hold; t += 50) {
    vi.advanceTimersByTime(50);
    g.frame?.(draw, []);
  }
  const end = pts[pts.length - 1];
  if (drag) g.onMove(pt([end[0] + drag[0], end[1] + drag[1]]));
  g.onUp();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "performance"] });
  S.loadDoc(EMPTY_DOC);
  env = {
    u: 1,
    nat: { w: 1920, h: 1080 },
    px: 1,
    slop: 6,
    grid: buildGrid([], 1),
    style: { color: "red", width: "m", fill: false, hand: true },
    hide: vi.fn(),
    editText: vi.fn(),
  };
});
afterEach(() => vi.useRealTimers());

describe("hold to snap", () => {
  it("a held circle becomes an ellipse; one undo returns the freehand stroke", () => {
    const f = fixture("circle-1");
    stroke(penTool, f.stroke, 500);
    expect(kinds()).toEqual(["ellipse"]);
    S.undoDoc();
    const m = S.currentDoc().marks[0];
    expect(m.kind === "pen" && m.pts.length).toBeGreaterThan(10);
    S.undoDoc();
    expect(kinds()).toEqual([]);
  });

  it("releasing before 450 ms or moving before it keeps the stroke freehand", () => {
    stroke(penTool, fixture("line-1").stroke, 300);
    expect(kinds()).toEqual(["pen"]);
    const g = penTool.onDown(env, pt([0, 0]))!;
    for (let x = 1; x <= 200; x++) g.onMove(pt([x, 0]));
    vi.advanceTimersByTime(300);
    g.frame?.(draw, []);
    g.onMove(pt([210, 0]));
    vi.advanceTimersByTime(300);
    g.frame?.(draw, []);
    g.onUp();
    expect(kinds()).toEqual(["pen", "pen"]);
  });

  it("after the snap the held pointer drags the line end", () => {
    stroke(penTool, [[0, 0], [100, 0], [200, 0]], 500, [0, 40]);
    const m = S.currentDoc().marks[0];
    if (m.kind !== "line") throw new Error(m.kind);
    expect(m.a).toEqual({ x: 0, y: 0 });
    expect(m.b).toEqual({ x: 200, y: 40 });
  });

  it("merges a held head stroke into the previous shaft; one undo returns both strokes", () => {
    const f = fixture("arrow-two-1");
    stroke(penTool, f.prev!);
    const shaftId = S.currentDoc().marks[0].id;
    stroke(penTool, f.stroke, 500);
    expect(kinds()).toEqual(["arrow"]);
    expect(env.hide).toHaveBeenCalledWith(new Set([shaftId]));
    S.undoDoc();
    expect(kinds()).toEqual(["pen", "pen"]);
  });

  it("never snaps a negative fixture", () => {
    for (const f of cases.filter((c) => c.name.startsWith("neg-") && c.expect === null)) {
      S.loadDoc(EMPTY_DOC);
      if (f.prev) stroke(penTool, f.prev);
      stroke(penTool, f.stroke, 500);
      expect(kinds().every((k) => k === "pen"), f.name).toBe(true);
    }
  });

  it("a still pointer gets its frame from the ghost timer", () => {
    const wake = vi.fn();
    const unbind = bindLiveLayer({ wake, ctx: () => null });
    const g = penTool.onDown(env, pt([0, 0]))!;
    g.onMove(pt([200, 0]));
    g.frame?.(draw, []);
    vi.advanceTimersByTime(249);
    expect(wake).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(wake).toHaveBeenCalledTimes(1);
    g.onUp();
    unbind();
  });

  it("the morph starts on the stroke and ends on the outline next to the stroke start", () => {
    const f = fixture("circle-1");
    const ink = inkOf(f.stroke);
    const m = shapeToMark(recognize(ink.pts)!, ink)!;
    const blend = morph(ink.pts, m, 1);
    expect(blend(0)[0].slice(0, 2)).toEqual(f.stroke[0]);
    const [x, y] = blend(1)[0];
    expect(Math.hypot(x - f.stroke[0][0], y - f.stroke[0][1])).toBeLessThan(20);
  });

  it("the highlighter snaps only to a straight line", () => {
    stroke(highlightTool, fixture("circle-1").stroke, 500);
    expect(kinds()).toEqual(["highlight"]);
    stroke(highlightTool, [[0, 0], [100, 0], [200, 0]], 500);
    const m = S.currentDoc().marks[1];
    expect(m.kind === "highlight" && m.pts.map(([x, y]) => [x, y])).toEqual([[0, 0], [200, 0]]);
  });
});

describe("snap on release", () => {
  const draw2 = (f: (typeof cases)[number]) => {
    S.loadDoc(EMPTY_DOC);
    if (f.prev) stroke(penTool, f.prev);
    stroke(penTool, f.stroke);
  };

  it("every arrow fixture snaps with no hold, quick mouse arrows included; one undo returns the freehand", () => {
    const arrows = cases.filter((c) => c.expect === "arrow");
    expect(arrows.filter((c) => c.name.startsWith("fast-")).length).toBe(32);
    for (const f of arrows) {
      draw2(f);
      expect(kinds(), f.name).toEqual(["arrow"]);
      S.undoDoc();
      expect(kinds(), f.name).toEqual(f.prev ? ["pen", "pen"] : ["pen"]);
    }
  });

  it("lines, rects, ellipses and every negative stay freehand without a hold", () => {
    for (const f of cases.filter((c) => c.expect !== "arrow")) {
      draw2(f);
      expect(kinds().every((k) => k === "pen"), f.name).toBe(true);
    }
  });

  it("skips arrows under 60 screen px, so handwriting stays ink", () => {
    const f = fixture("fast-hook-1");
    const xs = f.stroke.map((p) => p[0]), ys = f.stroke.map((p) => p[1]);
    const k = 50 / Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
    const small = f.stroke.map(([x, y]) => [x * k, y * k] as const);
    S.loadDoc(EMPTY_DOC);
    stroke(penTool, small);
    expect(kinds()).toEqual(["pen"]);
    env.px = 0.5;
    stroke(penTool, small);
    expect(kinds()).toEqual(["pen", "arrow"]);
  });

  it("the highlighter never snaps on release", () => {
    stroke(highlightTool, fixture("fast-hook-1").stroke);
    expect(kinds()).toEqual(["highlight"]);
  });
});

describe("scribble fill", () => {
  const base = { seed: 1, width: "m", hand: true } as const;
  const ellipse = { ...base, id: "e", color: "red", kind: "ellipse", cx: 500, cy: 400, rx: 150, ry: 100, fill: false } as const;
  const rect = { ...base, id: "r", color: "red", kind: "rect", x: 300, y: 200, w: 300, h: 120, fill: false } as const;
  /** Joins corners with a point every 8 px, like a pointer at speed. */
  const path = (corners: XY[]): XY[] =>
    corners.flatMap((a, i) => {
      const b = corners[i + 1];
      if (!b) return [a];
      const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8));
      return Array.from({ length: n }, (_, k): XY => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]);
    });
  /** Passes left and right across the ellipse, 12 px apart. */
  const zig = (cx: number, cy: number, rx: number, ry: number) =>
    path(Array.from({ length: 13 }, (_, i): XY => {
      const y = cy - ry * 0.8 + (ry * 1.6 * i) / 12;
      const half = rx * 0.85 * Math.sqrt(1 - ((y - cy) / ry) ** 2);
      return [i % 2 ? cx + half : cx - half, y];
    }));
  const scribbleIn = (...marks: Mark[]) => {
    S.loadDoc(EMPTY_DOC);
    for (const m of marks) S.addMark(m);
    env.grid = buildGrid(S.currentDoc().marks, 1);
    return (pts: readonly XY[]) => stroke(penTool, pts);
  };

  it("a scribble inside an empty ellipse or rect fills it; one undo brings back the shape and the scribble", () => {
    for (const shape of [ellipse, rect]) {
      scribbleIn(shape)(shape.kind === "ellipse" ? zig(500, 400, 150, 100) : zig(450, 260, 150, 60));
      expect(S.currentDoc().marks).toEqual([{ ...shape, fill: true }]);
      S.undoDoc();
      expect(S.currentDoc().marks.map((m) => [m.kind, "fill" in m && m.fill])).toEqual([[shape.kind, false], ["pen", false]]);
    }
  });

  it("fills only the topmost shape under it", () => {
    scribbleIn(ellipse, { ...ellipse, id: "e2" })(zig(500, 400, 150, 100));
    expect(S.currentDoc().marks.map((m) => m.id)).toEqual(["e", "e2"]);
    expect(S.currentDoc().marks.map((m) => "fill" in m && m.fill)).toEqual([false, true]);
  });

  it("hatching across a shape, writing inside a box, a circle in a circle and odd shapes stay ink", () => {
    const hatch = path(Array.from({ length: 13 }, (_, i): XY => [i % 2 ? 750 : 250, 280 + i * 20]));
    const writing = path(Array.from({ length: 21 }, (_, i): XY => [320 + i * 13, i % 2 ? 240 : 280]));
    const ring = path(Array.from({ length: 33 }, (_, i): XY => [500 + 80 * Math.cos(i / 5), 400 + 50 * Math.sin(i / 5)]));
    const cases: [Mark, readonly XY[]][] = [
      [ellipse, hatch],
      [rect, writing],
      [ellipse, ring],
      [{ ...ellipse, color: "blue" }, zig(500, 400, 150, 100)],
      [{ ...ellipse, fill: true }, zig(500, 400, 150, 100)],
      [ellipse, zig(500, 400, 40, 30)],
    ];
    for (const [shape, pts] of cases) {
      scribbleIn(shape)(pts);
      expect(S.currentDoc().marks[0]).toEqual(shape);
      expect(kinds()).toEqual([shape.kind, "pen"]);
    }
  });
});

describe("snapped marks", () => {
  it("screenshot 11 becomes a bent arrow whose bend handle reshapes it", () => {
    const m = shapeToMark(recognize(fixture("curved-screenshot-11").stroke)!, inkOf([]));
    if (m?.kind !== "arrow") throw new Error(String(m?.kind));
    expect(Math.abs(m.bend)).toBeGreaterThan(0.5);
    const bend = markHandles(m, 1).find((h) => h.id === "bend")!;
    expect(dragHandle(m, bend, 0, -20, 1)).not.toMatchObject({ bend: m.bend });
  });

  it("eases from 0 to 1 and jumps straight to 1 with no duration", () => {
    const t = { duration: 0.2, ease: [0.16, 1, 0.3, 1] as const };
    const ys = [0, 50, 100, 150, 200].map((ms) => progress(t, ms));
    expect(ys[0]).toBe(0);
    expect(ys[4]).toBe(1);
    expect(ys.every((y, i) => i === 0 || y > ys[i - 1])).toBe(true);
    expect(ys[2]).toBeGreaterThan(0.8);
    expect(progress({ duration: 0 }, 0)).toBe(1);
  });
});
