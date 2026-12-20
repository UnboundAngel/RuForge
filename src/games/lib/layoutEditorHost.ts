import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import {
  DEFAULT_AUTO_GHOST_LAYOUT,
  type GameLayout,
  type GameRecord,
} from "./games";
import {
  LAYOUT_EDITOR_FINISHED_EVENT,
  type LayoutEditorResult,
  type LayoutEditorSession,
} from "./layoutEditorEvents";
import { clampMiniGhostOpacity } from "@/store/types";

function seedLayout(game: GameRecord, fallbackOpacity: number): GameLayout {
  if (game.layout) return game.layout;
  return {
    corner: DEFAULT_AUTO_GHOST_LAYOUT.corner,
    width: DEFAULT_AUTO_GHOST_LAYOUT.width,
    height: DEFAULT_AUTO_GHOST_LAYOUT.height,
    opacity: clampMiniGhostOpacity(fallbackOpacity),
  };
}

/** Opens the full-monitor layout editor webview; RuForge main stays hidden until it finishes. */
export async function openGameLayoutEditor(opts: {
  game: GameRecord;
  fallbackOpacity: number;
  accent?: string;
}): Promise<void> {
  const session: LayoutEditorSession = {
    gameId: opts.game.id,
    gameName: opts.game.name,
    layout: seedLayout(opts.game, opts.fallbackOpacity),
    accent: opts.accent,
  };
  await invoke("open_layout_editor", { session });
}

export function listenLayoutEditorResult(
  onResult: (result: LayoutEditorResult) => void,
): Promise<UnlistenFn> {
  return listen<LayoutEditorResult>(LAYOUT_EDITOR_FINISHED_EVENT, (e) => {
    const payload = e.payload;
    if (!payload || typeof payload.gameId !== "string") return;
    onResult(payload);
  });
}
