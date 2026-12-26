import { describe, expect, it } from "vitest";
import { MUSIC_MENU_EDGE_PAD, placeSideFlyout } from "../../../src/components/music/musicMenuPlacement";

const viewport = { width: 1200, height: 800 };
const owner = { left: 300, right: 508 };
const size = { width: 208, height: 120 };

describe("placeSideFlyout", () => {
  it("centers on the hovered row, not its top edge", () => {
    const at = placeSideFlyout({ top: 400, height: 28 }, owner, size, viewport);
    expect(at.top + size.height / 2).toBe(400 + 28 / 2);
    expect(at.left).toBe(512);
  });

  it("centers on a small notch the same way", () => {
    const at = placeSideFlyout({ top: 200, height: 20 }, owner, size, viewport);
    expect(at.top).toBe(150);
  });

  it("flips to the left of the menu when the right side is off screen", () => {
    const at = placeSideFlyout({ top: 400, height: 28 }, { left: 900, right: 1108 }, size, viewport);
    expect(at.left).toBe(900 - 208 - 4);
  });

  it("slides down to stay on screen near the top", () => {
    const at = placeSideFlyout({ top: 4, height: 28 }, owner, size, viewport);
    expect(at.top).toBe(MUSIC_MENU_EDGE_PAD);
  });

  it("slides up to stay on screen near the bottom", () => {
    const at = placeSideFlyout({ top: 770, height: 28 }, owner, size, viewport);
    expect(at.top).toBe(800 - 120 - MUSIC_MENU_EDGE_PAD);
  });

  it("pins to the top pad when taller than the viewport", () => {
    const at = placeSideFlyout({ top: 400, height: 28 }, owner, { width: 208, height: 900 }, viewport);
    expect(at.top).toBe(MUSIC_MENU_EDGE_PAD);
  });
});
