import { describe, expect, it } from "vitest";
import {
  arrangeGhostDecision,
  nextGlanceHotkeyAction,
  nextOverlayHotkeyAction,
  shouldOpenOverlay,
  shouldOpenPinnedGlance,
  shouldRegisterOverlayHotkey,
  shouldSaveLayoutsOnArrangeExit,
} from "../../../src/games/lib/gameOverlayGate";

describe("overlay hotkey gating", () => {
  it("registers only while overlay is on and main is not foreground", () => {
    expect(
      shouldRegisterOverlayHotkey({ overlayEnabled: true, mainForeground: false, gameRunning: true }),
    ).toBe(true);
    expect(
      shouldRegisterOverlayHotkey({ overlayEnabled: true, mainForeground: true, gameRunning: true }),
    ).toBe(false);
    expect(
      shouldRegisterOverlayHotkey({ overlayEnabled: false, mainForeground: false, gameRunning: true }),
    ).toBe(false);
    expect(
      shouldRegisterOverlayHotkey({ overlayEnabled: true, mainForeground: false, gameRunning: false }),
    ).toBe(false);
  });

  it("refuses open when main is foreground, exclusive fullscreen, or overlay is off", () => {
    expect(
      shouldOpenOverlay({
        overlayEnabled: true,
        mainForeground: false,
        exclusiveFullscreen: false,
      }),
    ).toBe(true);
    expect(
      shouldOpenOverlay({
        overlayEnabled: true,
        mainForeground: true,
        exclusiveFullscreen: false,
      }),
    ).toBe(false);
    expect(
      shouldOpenOverlay({
        overlayEnabled: true,
        mainForeground: false,
        exclusiveFullscreen: true,
      }),
    ).toBe(false);
    expect(
      shouldOpenOverlay({
        overlayEnabled: false,
        mainForeground: false,
        exclusiveFullscreen: false,
      }),
    ).toBe(false);
  });
});

describe("pinned glance exclusive fullscreen", () => {
  it("blocks open while exclusive fullscreen", () => {
    expect(shouldOpenPinnedGlance({ exclusiveFullscreen: true })).toBe(false);
    expect(shouldOpenPinnedGlance({ exclusiveFullscreen: false })).toBe(true);
  });
});

describe("glance hotkey press sequence", () => {
  it("opens, un-ghosts, then closes", () => {
    expect(nextGlanceHotkeyAction({ open: false, ghosted: false })).toBe("open");
    expect(nextGlanceHotkeyAction({ open: true, ghosted: true })).toBe("unghost");
    expect(nextGlanceHotkeyAction({ open: true, ghosted: false })).toBe("close");
  });
});

describe("overlay hotkey arrange/lock sequence", () => {
  it("opens, locks when pinned, rearranges from locked, closes when unpinned", () => {
    expect(
      nextOverlayHotkeyAction({ open: false, arrangeMode: true, anyPinned: false }),
    ).toBe("open");
    expect(
      nextOverlayHotkeyAction({ open: true, arrangeMode: true, anyPinned: true }),
    ).toBe("lock");
    expect(
      nextOverlayHotkeyAction({ open: true, arrangeMode: false, anyPinned: true }),
    ).toBe("arrange");
    expect(
      nextOverlayHotkeyAction({ open: true, arrangeMode: true, anyPinned: false }),
    ).toBe("close");
  });
});

describe("arrange-mode ghost save/restore", () => {
  it("leaves ghost on enter when currently ghosted, restores that snapshot on exit", () => {
    expect(arrangeGhostDecision({ arrangeActive: true, wasGhosted: true })).toEqual({
      leaveGhost: true,
      restoreGhost: false,
    });
    expect(arrangeGhostDecision({ arrangeActive: true, wasGhosted: false })).toEqual({
      leaveGhost: false,
      restoreGhost: false,
    });
    expect(arrangeGhostDecision({ arrangeActive: false, wasGhosted: true })).toEqual({
      leaveGhost: false,
      restoreGhost: true,
    });
    expect(arrangeGhostDecision({ arrangeActive: false, wasGhosted: false })).toEqual({
      leaveGhost: false,
      restoreGhost: false,
    });
  });

  it("saves layouts only when a game is focused", () => {
    expect(
      shouldSaveLayoutsOnArrangeExit({ gameFocused: true, gameId: "minecraft-java" }),
    ).toBe(true);
    expect(shouldSaveLayoutsOnArrangeExit({ gameFocused: false, gameId: "minecraft-java" })).toBe(
      false,
    );
    expect(shouldSaveLayoutsOnArrangeExit({ gameFocused: true, gameId: null })).toBe(false);
  });
});
