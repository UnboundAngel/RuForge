import { invoke } from "@tauri-apps/api/core";
import {
  availableMonitors,
  currentMonitor,
  primaryMonitor,
} from "@tauri-apps/api/window";
import {
  GAME_GLANCE_LAYOUT_SAVE_EVENT,
  type GlanceLayout,
  type GameState,
  type Rect,
} from "./games";
import {
  glancePopoutWindowRect,
  resolveGlancePopoutLayout,
} from "./glancePopoutLayout";
import type { GlancePopoutSession } from "./glancePopoutEvents";
import { nextGlanceHotkeyAction, shouldOpenPinnedGlance } from "./gameOverlayGate";
import { gameOverlayIsExclusiveFullscreen } from "./gameOverlayHost";
import { pushPrivateRecord } from "@/lib/privateMailbox";

export type GlanceLayoutSaveRecord = { gameId: string; layout: unknown };

export async function glancePopoutIsOpen(): Promise<boolean> {
  return invoke<boolean>("glance_popout_is_open").catch(() => false);
}

export async function glancePopoutIsGhosted(): Promise<boolean> {
  return invoke<boolean>("glance_popout_is_ghosted").catch(() => false);
}

export async function closeGlancePopout(): Promise<void> {
  await invoke("glance_popout_close").catch(() => undefined);
}

export async function unghostGlancePopout(): Promise<void> {
  await invoke("glance_popout_unghost").catch(() => undefined);
}

export async function openGlancePopout(opts: {
  gameId: string;
  gameName: string;
  url: string;
  name: string;
  accent: string;
  glanceLayout?: GlanceLayout;
  gameMonitor: Rect | null;
}): Promise<void> {
  if (!(await shouldOpenPinnedGlanceAsync())) return;
  const layout = resolveGlancePopoutLayout(opts.glanceLayout);
  const monitors = await availableMonitors();
  const fallback = (await currentMonitor()) ?? (await primaryMonitor());
  const placed = glancePopoutWindowRect(layout, monitors, opts.gameMonitor, fallback);
  if (!placed) throw new Error("no monitor");
  await invoke("glance_popout_open", {
    args: {
      gameId: opts.gameId,
      gameName: opts.gameName,
      url: opts.url,
      name: opts.name,
      accent: opts.accent,
      opacity: layout.opacity,
      x: placed.rect.x,
      y: placed.rect.y,
      width: placed.rect.width,
      height: placed.rect.height,
    },
  });
}

async function shouldOpenPinnedGlanceAsync(): Promise<boolean> {
  const exclusive = await gameOverlayIsExclusiveFullscreen();
  const ok = shouldOpenPinnedGlance({ exclusiveFullscreen: exclusive });
  if (!ok) {
    console.warn(
      "pinned glance: refused while exclusive fullscreen (opening would minimize the game)",
    );
  }
  return ok;
}

/** Toggle: closed opens (pin or empty state); ghosted un-ghosts; interactive closes. */
export async function togglePinnedGlance(opts: {
  gameId: string;
  gameName: string;
  pin: { url: string; name: string } | undefined;
  accent: string;
  glanceLayout?: GlanceLayout;
  gameMonitor: Rect | null;
  /** @deprecated Empty-state pop-out replaced the toast. */
  onNoPin?: () => void;
}): Promise<void> {
  const open = await glancePopoutIsOpen();
  const ghosted = open ? await glancePopoutIsGhosted() : false;
  const action = nextGlanceHotkeyAction({ open, ghosted });
  if (action === "unghost") {
    await unghostGlancePopout();
    return;
  }
  if (action === "close") {
    await closeGlancePopout();
    return;
  }
  if (!(await shouldOpenPinnedGlanceAsync())) return;
  if (!opts.pin) {
    await openGlancePopout({
      gameId: opts.gameId,
      gameName: opts.gameName,
      url: "",
      name: "",
      accent: opts.accent,
      glanceLayout: opts.glanceLayout,
      gameMonitor: opts.gameMonitor,
    });
    return;
  }
  await openGlancePopout({
    gameId: opts.gameId,
    gameName: opts.gameName,
    url: opts.pin.url,
    name: opts.pin.name,
    accent: opts.accent,
    glanceLayout: opts.glanceLayout,
    gameMonitor: opts.gameMonitor,
  });
}

/**
 * Main wrote a new pin (or cleared it). Update the open pop-out session and ping it to pull.
 * Does not put the URL in the event payload.
 */
export async function syncGlancePopoutPin(
  gameId: string,
  pin: { url: string; name: string } | null,
): Promise<void> {
  if (!(await glancePopoutIsOpen())) return;
  const session = await fetchGlancePopoutSession();
  if (!session || session.gameId !== gameId) return;
  await invoke("glance_popout_update_pin", {
    url: pin?.url ?? "",
    name: pin?.name ?? "",
  }).catch(() => undefined);
}

export async function saveGlanceLayout(gameId: string, layout: GlanceLayout): Promise<void> {
  const record: GlanceLayoutSaveRecord = { gameId, layout };
  await pushPrivateRecord("game-glance-layout-save", "main", GAME_GLANCE_LAYOUT_SAVE_EVENT, record);
}

export async function fetchGlancePopoutSession(): Promise<GlancePopoutSession | null> {
  return invoke<GlancePopoutSession | null>("glance_popout_session").catch(() => null);
}

export function gameMonitorFromState(state: GameState): Rect | null {
  return state.monitor ?? null;
}
