import { describe, expect, it } from "vitest";
import {
  DEFAULT_GLANCE_POPOUT_LAYOUT,
  normalizeGlanceLayout,
} from "../../../src/games/lib/games";
import {
  glancePopoutWindowRect,
  nextGlancePopoutOpacity,
  resolveGlancePopoutLayout,
  shouldRegisterPinnedGlanceHotkey,
} from "../../../src/games/lib/glancePopoutLayout";

describe("normalizeGlanceLayout", () => {
  it("clamps size and opacity, drops junk", () => {
    expect(
      normalizeGlanceLayout({
        corner: "tr",
        width: 50,
        height: 9000,
        opacity: 0.2,
        x: 10,
        y: 20,
      }),
    ).toEqual({
      corner: "tr",
      width: 200,
      height: 2400,
      opacity: 0.4,
      x: 10,
      y: 20,
    });
    expect(normalizeGlanceLayout({ corner: "xx", width: 420, height: 640, opacity: 1 })).toBeUndefined();
    expect(normalizeGlanceLayout(null)).toBeUndefined();
  });
});

describe("default placement", () => {
  it("uses top-right 420x640 when nothing is saved", () => {
    expect(resolveGlancePopoutLayout(undefined)).toEqual(DEFAULT_GLANCE_POPOUT_LAYOUT);
    const primary = {
      position: { x: 0, y: 0 },
      size: { width: 1920, height: 1080 },
      scaleFactor: 1,
    };
    const gameMonitor = { x: 0, y: 0, width: 1920, height: 1080 };
    const placed = glancePopoutWindowRect(
      resolveGlancePopoutLayout(undefined),
      [primary],
      gameMonitor,
      primary,
    );
    expect(placed).toEqual({
      rect: { x: 1920 - 16 - 420, y: 16, width: 420, height: 640 },
      scale: 1,
    });
  });

  it("falls back to the game monitor when a saved position is off a missing display", () => {
    const gameMon = {
      position: { x: 0, y: 0 },
      size: { width: 1920, height: 1080 },
      scaleFactor: 1,
    };
    const layout = {
      corner: "tr" as const,
      x: 5000,
      y: 20,
      width: 420,
      height: 640,
      opacity: 1,
    };
    const placed = glancePopoutWindowRect(layout, [gameMon], gameMon.position && {
      x: gameMon.position.x,
      y: gameMon.position.y,
      width: gameMon.size.width,
      height: gameMon.size.height,
    }, gameMon);
    expect(placed).not.toBeNull();
    expect(placed!.rect.x).toBeGreaterThanOrEqual(0);
    expect(placed!.rect.x + placed!.rect.width).toBeLessThanOrEqual(1920);
  });
});

describe("hotkey registration gating", () => {
  it("registers only for a focused enabled game while detection is on", () => {
    expect(
      shouldRegisterPinnedGlanceHotkey({
        gameDetectionEnabled: true,
        focused: true,
        gameId: "minecraft-java",
        gameEnabled: true,
      }),
    ).toBe(true);
    expect(
      shouldRegisterPinnedGlanceHotkey({
        gameDetectionEnabled: true,
        focused: false,
        gameId: "minecraft-java",
        gameEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldRegisterPinnedGlanceHotkey({
        gameDetectionEnabled: false,
        focused: true,
        gameId: "minecraft-java",
        gameEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldRegisterPinnedGlanceHotkey({
        gameDetectionEnabled: true,
        focused: true,
        gameId: null,
        gameEnabled: true,
      }),
    ).toBe(false);
    expect(
      shouldRegisterPinnedGlanceHotkey({
        gameDetectionEnabled: true,
        focused: true,
        gameId: "minecraft-java",
        gameEnabled: false,
      }),
    ).toBe(false);
  });
});

describe("opacity step", () => {
  it("cycles through the ghost opacity ladder", () => {
    expect(nextGlancePopoutOpacity(1)).toBe(0.85);
    expect(nextGlancePopoutOpacity(0.4)).toBe(1);
  });
});
