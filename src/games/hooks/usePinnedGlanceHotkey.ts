import { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  EMPTY_GAME_STATE,
  GAME_STATE_EVENT,
  type GameState,
} from "../lib/games";
import { togglePinnedGlance } from "../lib/glancePopoutHost";
import { shouldRegisterPinnedGlanceHotkey } from "../lib/glancePopoutLayout";
import { listenPrivateState } from "@/lib/privateMailbox";
import { isLinuxPlatform } from "@/platformPaths";
import type { RuforgeSettings } from "@/store/types";
import { useSystemShortcuts, type SystemShortcut } from "@/hooks/useSystemShortcuts";
import { resolveGamesBinding } from "../hotkeys";

type HotkeyChord = string;

type Options = {
  settings: RuforgeSettings;
  notify: (message: string, kind?: "info" | "warning" | "error") => void;
  reportTakenChords: (chords: HotkeyChord[]) => void;
};

function isMainWindow(): boolean {
  try {
    return getCurrentWindow().label === "main";
  } catch {
    return false;
  }
}

/**
 * Main window only. Holds `games.openPinnedGlance` with the OS while a detected game is focused;
 * unregisters the moment focus leaves so leftover chords cannot steal keys.
 */
export function usePinnedGlanceHotkey({ settings, notify, reportTakenChords }: Options): void {
  const [gameState, setGameState] = useState<GameState>(EMPTY_GAME_STATE);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const notifyRef = useRef(notify);
  notifyRef.current = notify;
  const onMain = isMainWindow();

  useEffect(() => {
    if (!onMain) return;
    const unlisten = listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, (next) => {
      gameStateRef.current = next;
      setGameState(next);
    });
    return () => void unlisten.then((un) => un());
  }, [onMain]);

  const focusedGame = useMemo(() => {
    if (!onMain || !gameState.focused || !gameState.gameId || !settings.gameDetectionEnabled) return null;
    const game = settings.games.find((g) => g.id === gameState.gameId);
    return game?.enabled ? game : null;
  }, [onMain, gameState.focused, gameState.gameId, settings.gameDetectionEnabled, settings.games]);

  // Linux builds stub the glance pop-out, so its chord would only steal keys there.
  const active =
    onMain &&
    !isLinuxPlatform() &&
    shouldRegisterPinnedGlanceHotkey({
      gameDetectionEnabled: settings.gameDetectionEnabled,
      focused: gameState.focused,
      gameId: focusedGame?.id ?? null,
      gameEnabled: Boolean(focusedGame?.enabled),
    });

  const chords = resolveGamesBinding("games.openPinnedGlance", settings.hotkeyBindings);
  const shortcuts: SystemShortcut[] = useMemo(
    () =>
      chords.map((chord) => ({
        chord,
        run: () => {
          const s = settingsRef.current;
          const state = gameStateRef.current;
          const game =
            state.focused && state.gameId
              ? s.games.find((g) => g.id === state.gameId && g.enabled)
              : null;
          if (!game) return;
          void togglePinnedGlance({
            gameId: game.id,
            gameName: game.name,
            pin: game.pinnedResource,
            accent: typeof s.accentColor === "string" ? s.accentColor : "#9ad4b2",
            glanceLayout: game.glanceLayout,
            gameMonitor: state.monitor,
          }).catch((e) => console.error("pinned glance toggle failed", e));
        },
      })),
    [chords.join("|")],
  );

  useSystemShortcuts(active, shortcuts, reportTakenChords);
}
