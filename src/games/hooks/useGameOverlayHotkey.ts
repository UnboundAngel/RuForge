import { useEffect, useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import type { GameOverlayFgState } from "../lib/gameOverlayEvents";
import {
  fetchGameOverlayFgState,
  listenGameOverlayFg,
  setGameOverlayEnabled,
  toggleGameOverlay,
} from "../lib/gameOverlayHost";
import { shouldRegisterOverlayHotkey } from "../lib/gameOverlayGate";
import type { RuforgeSettings } from "@/store/types";
import { useSystemShortcuts, type SystemShortcut } from "@/hooks/useSystemShortcuts";
import { resolveGamesBinding } from "../hotkeys";
import { EMPTY_GAME_STATE, GAME_STATE_EVENT, type GameState } from "../lib/games";
import { listenPrivateState } from "@/lib/privateMailbox";
import { isLinuxPlatform } from "@/platformPaths";

type HotkeyChord = string;

type Options = {
  settings: RuforgeSettings;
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
 * Main window only. Holds `overlay.toggle` with the OS while an enabled detected game runs, main
 * is not foreground and the overlay setting is on; unregisters the moment any of those ends.
 */
export function useGameOverlayHotkey({ settings, reportTakenChords }: Options): void {
  // Linux builds stub the overlay, so nothing here registers, enables or polls it there.
  const onMain = isMainWindow() && !isLinuxPlatform();
  const [fg, setFg] = useState<GameOverlayFgState>({
    mainForeground: true,
    exclusiveFullscreen: false,
  });
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const fgRef = useRef(fg);
  fgRef.current = fg;
  const [gameState, setGameState] = useState<GameState>(EMPTY_GAME_STATE);

  useEffect(() => {
    if (!onMain) return;
    const unlisten = listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, setGameState);
    return () => void unlisten.then((un) => un());
  }, [onMain]);

  const gameRunning = useMemo(() => {
    if (!settings.gameDetectionEnabled || !gameState.gameId) return false;
    return Boolean(settings.games.find((g) => g.id === gameState.gameId)?.enabled);
  }, [settings.gameDetectionEnabled, settings.games, gameState.gameId]);
  const overlayLive = onMain && settings.inGameOverlayEnabled !== false && gameRunning;

  useEffect(() => {
    if (!overlayLive) return;
    void setGameOverlayEnabled(true);
    return () => {
      void setGameOverlayEnabled(false);
    };
  }, [overlayLive]);

  useEffect(() => {
    if (!overlayLive) return;
    let cancelled = false;
    void fetchGameOverlayFgState().then((s) => {
      if (!cancelled) setFg(s);
    });
    const unlisten = listenGameOverlayFg((next) => {
      fgRef.current = next;
      setFg(next);
    });
    return () => {
      cancelled = true;
      void unlisten.then((u) => u());
    };
  }, [overlayLive]);

  const active =
    onMain &&
    shouldRegisterOverlayHotkey({
      overlayEnabled: settings.inGameOverlayEnabled !== false,
      mainForeground: fg.mainForeground,
      gameRunning,
    });

  const chords = resolveGamesBinding("overlay.toggle", settings.hotkeyBindings);
  const shortcuts: SystemShortcut[] = useMemo(
    () =>
      chords.map((chord) => ({
        chord,
        run: () => {
          const s = settingsRef.current;
          if (s.inGameOverlayEnabled === false) return;
          if (fgRef.current.mainForeground || fgRef.current.exclusiveFullscreen) return;
          void toggleGameOverlay({
            accent: typeof s.accentColor === "string" ? s.accentColor : "#9ad4b2",
            arrangeMode: true,
          }).catch((e) => console.error("overlay toggle failed", e));
        },
      })),
    [chords.join("|")],
  );

  useSystemShortcuts(active, shortcuts, reportTakenChords);
}
