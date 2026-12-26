import { describe, expect, it } from "vitest";
import {
  anyOverlayWidgetPinned,
  clampOverlayWidget,
  defaultOverlayLayout,
  normalizeOverlayLayout,
  setOverlayWidgetPinned,
} from "../../../src/games/lib/gameOverlayLayout";

const vp = { width: 1280, height: 720 };

describe("clampOverlayWidget", () => {
  it("keeps the widget inside the viewport and respects min size", () => {
    expect(
      clampOverlayWidget(
        { x: -40, y: 900, width: 80, height: 40, pinned: true },
        vp,
      ),
    ).toEqual({
      x: 0,
      y: 600,
      width: 220,
      height: 120,
      pinned: true,
    });
  });

  it("clamps oversized widgets to the viewport", () => {
    const next = clampOverlayWidget(
      { x: 100, y: 100, width: 2000, height: 2000, pinned: false },
      { width: 800, height: 600 },
    );
    expect(next.width).toBeLessThanOrEqual(800);
    expect(next.height).toBeLessThanOrEqual(600);
    expect(next.x + next.width).toBeLessThanOrEqual(800);
    expect(next.y + next.height).toBeLessThanOrEqual(600);
  });
});

describe("defaultOverlayLayout", () => {
  it("places four distinct widgets", () => {
    const layout = defaultOverlayLayout(vp);
    const boxes = Object.values(layout);
    expect(boxes).toHaveLength(4);
    expect(new Set(boxes.map((b) => `${b.x},${b.y}`)).size).toBe(4);
    expect(anyOverlayWidgetPinned(layout)).toBe(false);
  });
});

describe("normalizeOverlayLayout", () => {
  it("fills missing widgets from defaults and clamps", () => {
    const layout = normalizeOverlayLayout(
      {
        notifications: { x: -10, y: 10, width: 300, height: 200, pinned: true },
      },
      vp,
    );
    expect(layout.notifications.pinned).toBe(true);
    expect(layout.notifications.x).toBe(0);
    expect(layout.nowPlaying.width).toBeGreaterThan(0);
    expect(layout.glance.pinned).toBe(false);
  });
});

describe("setOverlayWidgetPinned", () => {
  it("toggles one widget without mutating others", () => {
    const base = defaultOverlayLayout(vp);
    const next = setOverlayWidgetPinned(base, "glance", true);
    expect(next.glance.pinned).toBe(true);
    expect(next.notifications.pinned).toBe(false);
    expect(base.glance.pinned).toBe(false);
  });
});
