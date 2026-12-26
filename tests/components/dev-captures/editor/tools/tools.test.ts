import { describe, expect, it } from "vitest";
import type { Mark } from "../../../../../src/components/dev-captures/editor/doc/markTypes";
import { textLayout, type TextMark } from "../../../../../src/components/dev-captures/editor/render/textLayout";
import { snapAngle } from "../../../../../src/components/dev-captures/editor/tools/geom";
import { dragHandle, handleCursor, markHandles, selectionFrame, translate, type Handle } from "../../../../../src/components/dev-captures/editor/tools/handles";
import { shapeFields } from "../../../../../src/components/dev-captures/editor/tools/shapes";

const base = { id: "m", seed: 1, color: "red", width: "m", hand: true } as const;
const rect: Mark = { ...base, kind: "rect", x: 10, y: 20, w: 100, h: 50, fill: false };
const arrow: Mark = { ...base, kind: "arrow", a: { x: 0, y: 0 }, b: { x: 100, y: 0 }, bend: 0 };
const text: TextMark = { ...base, kind: "text", x: 50, y: 50, wrap: null, text: "hello world", bg: false };
const handle = (m: Mark, pick: (h: Handle) => boolean) => markHandles(m, 1).find(pick)!;

describe("shapeFields", () => {
  const a = { x: 10, y: 10 };
  const none = { shift: false, alt: false };
  it("normalizes a rect dragged up-left", () => {
    expect(shapeFields("rect", a, { x: 0, y: 4 }, none, true)).toEqual({ kind: "rect", x: 0, y: 4, w: 10, h: 6, fill: true });
  });
  it("shift squares, alt grows from the center", () => {
    expect(shapeFields("ellipse", a, { x: 14, y: 12 }, { shift: true, alt: true }, false)).toEqual({
      kind: "ellipse", cx: 10, cy: 10, rx: 4, ry: 4, fill: false,
    });
  });
  it("shift snaps lines to 15 degrees, alt mirrors the start", () => {
    const f = shapeFields("arrow", a, { x: 20, y: 11 }, { shift: true, alt: true }, false);
    expect(f).toMatchObject({ kind: "arrow", bend: 0 });
    if (f.kind !== "arrow") throw new Error("kind");
    expect(f.b.y).toBeCloseTo(10);
    expect(f.a.x).toBeCloseTo(2 * a.x - f.b.x);
  });
});

describe("snapAngle", () => {
  it("keeps the length and lands on a 15 degree step", () => {
    const p = snapAngle({ x: 0, y: 0 }, { x: 10, y: 9 });
    expect(Math.hypot(p.x, p.y)).toBeCloseTo(Math.hypot(10, 9));
    expect(Math.atan2(p.y, p.x)).toBeCloseTo(Math.PI / 4);
  });
});

describe("handles", () => {
  it("rect and ellipse get 8, text 6 (no top or bottom), arrow 3, pen none", () => {
    expect(markHandles(rect, 1)).toHaveLength(8);
    expect(markHandles(text, 1)).toHaveLength(6);
    expect(markHandles(arrow, 1).map((h) => h.id)).toEqual(["a", "b", "bend"]);
    expect(markHandles({ ...base, kind: "pen", pts: [[0, 0, 0.5]], sim: true }, 1)).toEqual([]);
  });

  it("cursors follow the handle position", () => {
    const at = (fx: number, fy: number) => handleCursor(handle(rect, (h) => h.id === "box" && h.fx === fx && h.fy === fy));
    expect([at(0, 0), at(1, 0), at(0.5, 0), at(1, 0.5)]).toEqual(["nwse-resize", "nesw-resize", "ns-resize", "ew-resize"]);
  });

  it("corner drag moves only its edges and flips cleanly past the opposite corner", () => {
    const se = handle(rect, (h) => h.id === "box" && h.fx === 1 && h.fy === 1);
    expect(dragHandle(rect, se, 10, 5, 1)).toMatchObject({ x: 10, y: 20, w: 110, h: 55 });
    expect(dragHandle(rect, se, -150, 0, 1)).toMatchObject({ x: -40, w: 50 });
  });

  it("bend handle follows the pointer along the chord normal", () => {
    const bend = handle(arrow, (h) => h.id === "bend");
    expect(dragHandle(arrow, bend, 0, 30, 1)).toMatchObject({ bend: 30 });
    expect(dragHandle(arrow, handle(arrow, (h) => h.id === "b"), 5, 5, 1)).toMatchObject({ b: { x: 105, y: 5 } });
  });

  it("text sides set the wrap width, corners step the size and pin the opposite corner", () => {
    const e = handle(text, (h) => h.id === "box" && h.fx === 1 && h.fy === 0.5);
    expect(dragHandle(text, e, -20, 0, 1)).toMatchObject({ x: 50, wrap: textLayout(text, 1).box.w - 20 });
    const nw = handle(text, (h) => h.id === "box" && h.fx === 0 && h.fy === 0);
    const big = dragHandle(text, nw, -40, -40, 1);
    expect(big).toMatchObject({ width: "xl" });
    if (big.kind !== "text") throw new Error("kind");
    const from = textLayout(text, 1).box;
    const to = textLayout(big, 1).box;
    expect(to.x + to.w).toBeCloseTo(from.x + from.w);
    expect(to.y + to.h).toBeCloseTo(from.y + from.h);
  });

  it("translate moves every kind and the frame wraps a multi-selection", () => {
    expect(translate(arrow, 1, 2)).toMatchObject({ a: { x: 1, y: 2 }, b: { x: 101, y: 2 } });
    expect(translate(rect, 1, 2)).toMatchObject({ x: 11, y: 22 });
    expect(selectionFrame([arrow], 1)).toBeNull();
    expect(selectionFrame([rect], 1)).toEqual({ x: 10, y: 20, w: 100, h: 50 });
    const f = selectionFrame([rect, arrow], 1)!;
    expect(f.x).toBeLessThanOrEqual(0);
    expect(f.x + f.w).toBeGreaterThanOrEqual(110);
  });
});
