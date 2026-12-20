import { invoke } from "@tauri-apps/api/core";
import type { UnlistenFn } from "@tauri-apps/api/event";
import { listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { bumpCounter } from "@/lib/activityLog";
import {
  applyDesktopIslandControl,
  emitDesktopIslandControl,
  type DesktopIslandControl,
} from "@/lib/desktopIslandBridge";
import {
  GAME_OVERLAY_ACTION_EVENT,
  GAME_OVERLAY_ARRANGE_EVENT,
  GAME_OVERLAY_FG_EVENT,
  GAME_OVERLAY_LABEL,
  GAME_OVERLAY_STATE_EVENT,
  type GameOverlayAction,
  type GameOverlayFgState,
  type GameOverlaySession,
  type GameOverlayStatePayload,
} from "./gameOverlayEvents";
import { nextOverlayHotkeyAction, shouldOpenOverlay } from "./gameOverlayGate";
import {
  anyOverlayWidgetPinned,
  loadOverlayLayout,
} from "./gameOverlayLayout";
import {
  listenPrivateQueue,
  listenPrivateState,
  postPrivateState,
  pushPrivateRecord,
} from "@/lib/privateMailbox";
import { getMainPlaybackBridge } from "@/lib/mainPlaybackBridge";
import { useRuforgeStore } from "@/store/ruforgeStore";

export async function setGameOverlayEnabled(enabled: boolean): Promise<void> {
  await invoke("game_overlay_set_enabled", { enabled }).catch(() => undefined);
}

export async function fetchGameOverlayFgState(): Promise<GameOverlayFgState> {
  return invoke<GameOverlayFgState>("game_overlay_fg_state").catch(() => ({
    mainForeground: true,
    exclusiveFullscreen: false,
  }));
}

export async function gameOverlayIsOpen(): Promise<boolean> {
  return invoke<boolean>("game_overlay_is_open").catch(() => false);
}

export async function gameOverlayIsExclusiveFullscreen(): Promise<boolean> {
  return invoke<boolean>("game_overlay_is_exclusive_fullscreen").catch(() => false);
}

export async function openGameOverlay(opts: {
  accent: string;
  arrangeMode?: boolean;
  focusPanel?: string | null;
}): Promise<void> {
  const fg = await fetchGameOverlayFgState();
  if (
    !shouldOpenOverlay({
      overlayEnabled: true,
      mainForeground: fg.mainForeground,
      exclusiveFullscreen: fg.exclusiveFullscreen,
    })
  ) {
    return;
  }
  await invoke("game_overlay_open", {
    args: {
      arrangeMode: opts.arrangeMode ?? true,
      focusPanel: opts.focusPanel ?? null,
      accent: opts.accent,
    },
  });
  bumpCounter("feature:overlay");
}

export async function closeGameOverlay(): Promise<void> {
  await invoke("game_overlay_close").catch(() => undefined);
}

export async function setGameOverlayArrange(arrange: boolean): Promise<void> {
  await invoke("game_overlay_set_arrange", { arrange });
}

export async function toggleGameOverlay(opts: {
  accent: string;
  arrangeMode?: boolean;
  focusPanel?: string | null;
}): Promise<void> {
  const open = await gameOverlayIsOpen();
  const session = open ? await fetchGameOverlaySession() : null;
  const arrangeMode = session?.arrangeMode ?? true;
  const anyPinned = anyOverlayWidgetPinned(
    loadOverlayLayout({
      width: typeof window !== "undefined" ? window.screen.width : 1280,
      height: typeof window !== "undefined" ? window.screen.height : 720,
    }),
  );
  const action = nextOverlayHotkeyAction({ open, arrangeMode, anyPinned });
  if (action === "open") {
    await openGameOverlay({ ...opts, arrangeMode: opts.arrangeMode ?? true });
    return;
  }
  if (action === "lock") {
    await setGameOverlayArrange(false);
    return;
  }
  if (action === "arrange") {
    await setGameOverlayArrange(true);
    return;
  }
  await closeGameOverlay();
}

export async function fetchGameOverlaySession(): Promise<GameOverlaySession | null> {
  return invoke<GameOverlaySession | null>("game_overlay_session").catch(() => null);
}

export async function pushGameOverlayState(payload: GameOverlayStatePayload): Promise<void> {
  await postPrivateState(
    "game-overlay-state",
    GAME_OVERLAY_LABEL,
    GAME_OVERLAY_STATE_EVENT,
    payload,
  );
}

export async function emitGameOverlayAction(action: GameOverlayAction): Promise<void> {
  await pushPrivateRecord("game-overlay-action", "main", GAME_OVERLAY_ACTION_EVENT, action);
}

export function listenGameOverlayState(
  onState: (payload: GameOverlayStatePayload) => void,
): Promise<UnlistenFn> {
  return listenPrivateState<GameOverlayStatePayload>(
    "game-overlay-state",
    GAME_OVERLAY_STATE_EVENT,
    (payload) => {
      if (!payload || typeof payload !== "object") return;
      onState(payload);
    },
  );
}

export function listenGameOverlayAction(
  onAction: (action: GameOverlayAction) => void,
): Promise<UnlistenFn> {
  return listenPrivateQueue<GameOverlayAction>(
    "game-overlay-action",
    GAME_OVERLAY_ACTION_EVENT,
    (action) => {
      if (!action || typeof action !== "object" || typeof action.type !== "string") return;
      onAction(action);
    },
  );
}

export function listenGameOverlayFg(
  onState: (payload: GameOverlayFgState) => void,
): Promise<UnlistenFn> {
  return listenPrivateState<GameOverlayFgState>("game-overlay-fg", GAME_OVERLAY_FG_EVENT, (payload) => {
    if (!payload || typeof payload !== "object") return;
    onState(payload);
  });
}

export function listenGameOverlayArrange(
  onArrange: (active: boolean) => void,
): Promise<UnlistenFn> {
  return listen<{ active?: boolean }>(GAME_OVERLAY_ARRANGE_EVENT, (e) => {
    onArrange(e.payload?.active === true);
  });
}

async function forwardPlaybackToSurface(control: DesktopIslandControl): Promise<void> {
  const owner = useRuforgeStore.getState().activityOwner;
  if (owner === "video-mini") {
    await pushPrivateRecord(
      "playback-surface-control",
      "mini",
      "playback-surface-control",
      control,
    );
    return;
  }
  if (owner === "music-mini") {
    await pushPrivateRecord(
      "playback-surface-control",
      "music-mini",
      "playback-surface-control",
      control,
    );
  }
}

export async function applyGameOverlayAction(action: GameOverlayAction): Promise<void> {
  switch (action.type) {
    case "close":
      await closeGameOverlay();
      return;
    case "openDownloads": {
      applyDesktopIslandControl({ type: "openDownloads" });
      await closeGameOverlay();
      const main = await WebviewWindow.getByLabel("main");
      if (main) {
        try {
          await main.unminimize();
        } catch {
          /* ignore */
        }
        try {
          await main.show();
        } catch {
          /* ignore */
        }
        try {
          await main.setFocus();
        } catch {
          /* ignore */
        }
      }
      return;
    }
    case "togglePlay": {
      const control: DesktopIslandControl = { type: "togglePlay" };
      if (getMainPlaybackBridge()) applyDesktopIslandControl(control);
      else await forwardPlaybackToSurface(control);
      return;
    }
    case "skipNext": {
      const control: DesktopIslandControl = { type: "skipNext" };
      if (getMainPlaybackBridge()) applyDesktopIslandControl(control);
      else await forwardPlaybackToSurface(control);
      return;
    }
    case "seekBy": {
      const control: DesktopIslandControl = { type: "skipBy", delta: action.delta };
      if (getMainPlaybackBridge()) applyDesktopIslandControl(control);
      else await forwardPlaybackToSurface(control);
      return;
    }
    default:
      return;
  }
}

/** Island-shaped controls from the overlay when main owns playback. */
export async function emitOverlayPlayback(control: DesktopIslandControl): Promise<void> {
  if (getMainPlaybackBridge()) {
    await emitDesktopIslandControl(control);
    return;
  }
  await forwardPlaybackToSurface(control);
}
