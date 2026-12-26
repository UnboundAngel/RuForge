import { describe, expect, it } from "vitest";
import { RADIAL_MENU_HUB_R, sliceIndexAt } from "../../src/lib/radialMenuAnchor";

const OUTER = 150;

describe("sliceIndexAt", () => {
  it("maps the four compass points onto a four-slice menu that starts at the top", () => {
    expect(sliceIndexAt(0, -80, 4, OUTER)).toBe(0);
    expect(sliceIndexAt(80, 0, 4, OUTER)).toBe(1);
    expect(sliceIndexAt(0, 80, 4, OUTER)).toBe(2);
    expect(sliceIndexAt(-80, 0, 4, OUTER)).toBe(3);
  });

  it("wraps a point just left of the top onto the last slice when it is nearer", () => {
    expect(sliceIndexAt(-80, -10, 4, OUTER)).toBe(3);
    expect(sliceIndexAt(-10, -80, 4, OUTER)).toBe(0);
  });

  it("splits five slices by nearest center", () => {
    expect(sliceIndexAt(0, -80, 5, OUTER)).toBe(0);
    expect(sliceIndexAt(76, -25, 5, OUTER)).toBe(1);
    expect(sliceIndexAt(-76, -25, 5, OUTER)).toBe(4);
  });

  it("returns null on the hub, past the rim and with no items", () => {
    expect(sliceIndexAt(0, 0, 4, OUTER)).toBeNull();
    expect(sliceIndexAt(10, 10, 4, OUTER)).toBeNull();
    expect(sliceIndexAt(0, -151, 4, OUTER)).toBeNull();
    expect(sliceIndexAt(0, -80, 0, OUTER)).toBeNull();
  });

  it("counts the hub edge and the rim edge as inside", () => {
    expect(sliceIndexAt(0, -RADIAL_MENU_HUB_R, 4, OUTER)).toBe(0);
    expect(sliceIndexAt(OUTER, 0, 4, OUTER)).toBe(1);
  });
});
