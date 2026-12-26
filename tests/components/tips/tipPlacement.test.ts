import { describe, expect, it } from "vitest";

import { inkTrail, type Box } from "../../../src/components/tips/inkPaths";
import { cornerSpot, placeNote, type TipView } from "../../../src/components/tips/tipPlacement";

const view: TipView = { w: 1280, h: 800, top: 48, bottom: 48 };
const size = { w: 288, h: 110 };

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function inView(b: Box): boolean {
  return b.x >= 0 && b.y >= view.top && b.x + b.w <= view.w && b.y + b.h <= view.h - view.bottom;
}

describe("placeNote", () => {
  const targets: Record<string, Box> = {
    "rail button, far left": { x: 10, y: 60, w: 40, h: 40 },
    "bell, top right": { x: 1180, y: 4, w: 40, h: 40 },
    "card in the middle": { x: 500, y: 300, w: 260, h: 146 },
    "low on the right": { x: 900, y: 640, w: 320, h: 60 },
  };

  for (const [name, target] of Object.entries(targets)) {
    it(`finds free space on screen for the ${name}`, () => {
      const spot = placeNote(target, size, view);
      expect(spot).not.toBeNull();
      const note = { ...spot!, ...size };
      expect(inView(note)).toBe(true);
      expect(overlaps(note, target)).toBe(false);
    });
  }

  it("goes on the roomier side", () => {
    const left = placeNote({ x: 40, y: 300, w: 60, h: 40 }, size, view)!;
    const right = placeNote({ x: 1180, y: 300, w: 60, h: 40 }, size, view)!;
    expect(left.x).toBeGreaterThan(100);
    expect(right.x + size.w).toBeLessThan(1180);
  });

  it("moves off busy page content to an emptier spot", () => {
    const target: Box = { x: 10, y: 60, w: 40, h: 40 };
    const heading: Box = { x: 60, y: 100, w: 400, h: 60 };
    const near = placeNote(target, size, view)!;
    expect(overlaps({ ...near, ...size }, heading)).toBe(true);
    const busy = (b: Box) => (overlaps(b, heading) ? 5 : 0);
    const free = placeNote(target, size, view, busy)!;
    expect(overlaps({ ...free, ...size }, heading)).toBe(false);
  });

  it("gives up when the target fills the screen, so the caller parks it in the corner", () => {
    expect(placeNote({ x: 0, y: 0, w: 1280, h: 800 }, size, view)).toBeNull();
  });

  it("parks in the corner above the bottom strip", () => {
    const c = cornerSpot(size, { ...view, bottom: 112 });
    expect(c.x + size.w).toBe(1280 - 16);
    expect(c.y + size.h).toBe(800 - 112);
  });
});

describe("inkTrail", () => {
  it("starts outside the note and stops short of the target", () => {
    const note: Box = { x: 100, y: 500, w: 288, h: 110 };
    const target: Box = { x: 600, y: 300, w: 200, h: 50 };
    const { trail, loop } = inkTrail(note, target);
    expect(trail).not.toMatch(/NaN|Infinity/);
    expect(loop).not.toMatch(/NaN|Infinity/);
    const nums = trail.match(/-?\d+(\.\d+)?/g)!.map(Number);
    const [sx, sy] = nums.slice(0, 2);
    const [ex, ey] = nums.slice(-2);
    expect(overlaps({ x: sx, y: sy, w: 0.1, h: 0.1 }, note)).toBe(false);
    expect(overlaps({ x: ex, y: ey, w: 0.1, h: 0.1 }, target)).toBe(false);
  });

  it("stays finite when the target sits straight above the note", () => {
    const { trail } = inkTrail({ x: 400, y: 400, w: 288, h: 110 }, { x: 494, y: 100, w: 100, h: 40 });
    expect(trail).not.toMatch(/NaN|Infinity/);
  });
});
