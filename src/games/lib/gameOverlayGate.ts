/** Pure gating for the in-game overlay hotkey and open path. */

/** Users who never play a detected game must not lose the chord system-wide. */
export function shouldRegisterOverlayHotkey(opts: {
  overlayEnabled: boolean;
  mainForeground: boolean;
  gameRunning: boolean;
}): boolean {
  return opts.overlayEnabled && opts.gameRunning && !opts.mainForeground;
}

export function shouldOpenOverlay(opts: {
  overlayEnabled: boolean;
  mainForeground: boolean;
  exclusiveFullscreen: boolean;
}): boolean {
  return (
    opts.overlayEnabled && !opts.mainForeground && !opts.exclusiveFullscreen
  );
}

/** Pinned glance must not show over exclusive fullscreen (same check as the overlay). */
export function shouldOpenPinnedGlance(opts: {
  exclusiveFullscreen: boolean;
}): boolean {
  return !opts.exclusiveFullscreen;
}

export type GlanceHotkeyAction = "open" | "unghost" | "close";

/** First press opens, ghosted press un-ghosts, second press closes. */
export function nextGlanceHotkeyAction(state: {
  open: boolean;
  ghosted: boolean;
}): GlanceHotkeyAction {
  if (!state.open) return "open";
  if (state.ghosted) return "unghost";
  return "close";
}

export type OverlayHotkeyAction = "open" | "lock" | "arrange" | "close";

/**
 * Discord-style: closed opens arrange; arrange with any pin locks; arrange with none closes;
 * locked returns to arrange.
 */
export function nextOverlayHotkeyAction(state: {
  open: boolean;
  arrangeMode: boolean;
  anyPinned: boolean;
}): OverlayHotkeyAction {
  if (!state.open) return "open";
  if (!state.arrangeMode) return "arrange";
  if (state.anyPinned) return "lock";
  return "close";
}

export function shouldSaveLayoutsOnArrangeExit(opts: {
  gameFocused: boolean;
  gameId: string | null;
}): boolean {
  return opts.gameFocused && typeof opts.gameId === "string" && opts.gameId.length > 0;
}

export type ArrangeGhostDecision = {
  leaveGhost: boolean;
  restoreGhost: boolean;
};

/** Arrange mode temporarily leaves ghost; on exit restore only if it was ghosted before. */
export function arrangeGhostDecision(opts: {
  arrangeActive: boolean;
  wasGhosted: boolean;
}): ArrangeGhostDecision {
  if (opts.arrangeActive) {
    return { leaveGhost: opts.wasGhosted, restoreGhost: false };
  }
  return { leaveGhost: false, restoreGhost: opts.wasGhosted };
}
