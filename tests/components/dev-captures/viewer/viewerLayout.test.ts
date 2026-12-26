import { describe, expect, it } from "vitest";
import { actualZoom, fitRect, morphFrame, NO_ZOOM, sideZones, slotFor, wheelStep, zoomAt } from "../../../../src/components/dev-captures/viewer/viewerLayout";

const VIEW = { w: 1600, h: 1000 };

describe("fitRect", () => {
  it("fits a 4K shot into the stage below the chrome", () => {
    expect(fitRect({ w: 3840, h: 2160 }, VIEW, 1.5)).toEqual({ w: 1440, h: 810, x: 80, y: 103 });
  });

  it("upscales a small shot to fill the stage", () => {
    const r = fitRect({ w: 640, h: 400 }, VIEW, 1);
    expect(r.h).toBe(816);
    expect(r.w).toBeCloseTo(1305.6);
    expect(r.x + r.w / 2).toBeCloseTo(800);
  });

  it("caps the upscale at 4x CSS size", () => {
    expect(fitRect({ w: 64, h: 32 }, VIEW, 2)).toEqual({ w: 128, h: 64, x: 736, y: 476 });
  });

  it("uses 16:9 at full width before the size is known", () => {
    expect(fitRect(null, VIEW, 1)).toEqual({ w: 1440, h: 810, x: 80, y: 103 });
  });

  it("is height-bound for tall shots", () => {
    const r = fitRect({ w: 1000, h: 2000 }, VIEW, 1);
    expect(r.h).toBe(816);
    expect(r.w).toBe(408);
    expect(r.x + r.w / 2).toBe(800);
  });
});

describe("slotFor", () => {
  const same = () => 1000;

  it("keeps the current slide in place", () => {
    expect(slotFor(0, same)).toEqual({ x: 0, scale: 1, opacity: 1 });
  });

  it("peeks neighbors one gap past the current edge", () => {
    expect(slotFor(1, same)).toEqual({ x: 954, scale: 0.86, opacity: 0.45 });
    expect(slotFor(-1, same)).toEqual({ x: -954, scale: 0.86, opacity: 0.45 });
  });

  it("parks the second neighbor hidden past the first", () => {
    expect(slotFor(2, same)).toEqual({ x: 1838, scale: 0.86, opacity: 0 });
  });

  it("uses each neighbor's own width", () => {
    const widths: Record<number, number> = { 0: 1000, 1: 500 };
    expect(slotFor(1, (o) => widths[o]!).x).toBe(500 + 24 + 215);
  });
});

describe("sideZones", () => {
  it("runs from the window edge to the slide edge", () => {
    const zones = sideZones({ x: 80, y: 103, w: 1440, h: 810 }, VIEW);
    expect(zones.prev).toEqual({ x: 0, y: 103, w: 80, h: 810 });
    expect(zones.next).toEqual({ x: 1520, y: 103, w: 80, h: 810 });
  });
});

describe("morphFrame", () => {
  const fit = { x: 80, y: 103, w: 1440, h: 810 };

  it("ends at identity", () => {
    expect(morphFrame({ x: 10, y: 20, w: 144, h: 81 }, fit, 1, 16)).toEqual({
      tx: 0,
      ty: 0,
      sx: 1,
      sy: 1,
      ix: 1,
      iy: 1,
      radius: "12px / 12px",
    });
  });

  it("starts on the thumb rect with its radius", () => {
    const f = morphFrame({ x: 10, y: 20, w: 144, h: 81 }, fit, 0, 16);
    expect(f.sx).toBeCloseTo(0.1);
    expect(f.sy).toBeCloseTo(0.1);
    expect(f.tx).toBeCloseTo(82 - 800);
    expect(f.ty).toBeCloseTo(60.5 - 508);
    expect(f.radius).toBe("160px / 160px");
  });

  it("crops a mismatched thumb like object-cover instead of stretching", () => {
    const f = morphFrame({ x: 0, y: 0, w: 100, h: 100 }, { x: 0, y: 0, w: 1000, h: 500 }, 0, 6);
    expect(f.sx * f.ix).toBeCloseTo(f.sy * f.iy);
    expect(f.sx * f.ix * 1000).toBeGreaterThanOrEqual(100);
    expect(f.sy * f.iy * 500).toBeCloseTo(100);
  });
});

describe("zoom", () => {
  const fit = { w: 1000, h: 500 };

  it("keeps the point under the cursor", () => {
    expect(zoomAt(NO_ZOOM, 2, { x: 100, y: 0 }, fit, 4)).toEqual({ z: 2, x: -100, y: 0 });
  });

  it("clamps to fit and the max", () => {
    expect(zoomAt({ z: 2, x: -100, y: 40 }, 0.5, { x: 0, y: 0 }, fit, 4)).toEqual({ z: 1, x: 0, y: 0 });
    expect(zoomAt(NO_ZOOM, 10, { x: 0, y: 0 }, fit, 4).z).toBe(4);
  });

  it("reads 1:1 physical from the natural size", () => {
    expect(actualZoom({ w: 3840, h: 2160 }, { w: 1440, h: 810 }, 1.5)).toBeCloseTo(2560 / 1440);
  });
});

describe("wheelStep", () => {
  it("steps once per 60px of sideways travel", () => {
    expect(wheelStep(0, 30)).toEqual({ acc: 30, step: 0 });
    expect(wheelStep(30, 40)).toEqual({ acc: 0, step: 1 });
    expect(wheelStep(0, -70)).toEqual({ acc: 0, step: -1 });
  });
});
