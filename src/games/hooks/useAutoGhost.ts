import { useCallback, useEffect, useRef, useState } from "react";
import {
  availableMonitors,
  currentMonitor,
  getCurrentWindow,
  PhysicalPosition,
  PhysicalSize,
} from "@tauri-apps/api/window";
import {
  autoGhostReducer,
  DEFAULT_AUTO_GHOST_LAYOUT,
  EMPTY_GAME_STATE,
  GAME_LAYOUT_SAVE_EVENT,
  GAME_STATE_EVENT,
  INITIAL_AUTO_GHOST,
  layoutWindowRect,
  nearestCorner,
  pickTargetMonitor,
  type AutoGhostEvent,
  type GameLayout,
  type GameRecord,
  type GameState,
  type Rect,
} from "../lib/games";
import { listenPrivateState, pushPrivateRecord } from "@/lib/privateMailbox";
import type { GameLayoutSaveRecord } from "../lib/gameDetectionHost";
import { clampMiniGhostOpacity, type RuforgeSettings } from "@/store/types";

type Options = {
  settings: RuforgeSettings;
  canGhost: boolean;
  ghostMode: boolean;
  setGhostMode: (on: boolean) => void;
};

function findGame(settings: RuforgeSettings, id: string | null): GameRecord | null {
  if (!id || !settings.gameDetectionEnabled) return null;
  const game = settings.games.find((g) => g.id === id);
  return game?.enabled ? game : null;
}

/** Default corner/size/opacity when the game has no saved layout; never shrink a larger mini. */
async function defaultGhostLayout(opacity: number): Promise<GameLayout> {
  const win = getCurrentWindow();
  const [inner, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
  const logicalW = Math.round(inner.width / scale);
  const logicalH = Math.round(inner.height / scale);
  return {
    corner: DEFAULT_AUTO_GHOST_LAYOUT.corner,
    width: Math.max(logicalW, DEFAULT_AUTO_GHOST_LAYOUT.width),
    height: Math.max(logicalH, DEFAULT_AUTO_GHOST_LAYOUT.height),
    opacity,
  };
}

async function applyLayout(layout: GameLayout, gameMonitor: Rect | null): Promise<void> {
  const win = getCurrentWindow();
  const monitors = await availableMonitors();
  const fallback = await currentMonitor();
  const { target, branch } = pickTargetMonitor(monitors, gameMonitor, fallback);
  if (branch === "matched-center" || branch === "matched-exact-position") {
    console.warn(`auto-ghost: matched game monitor (${branch})`);
  } else {
    console.warn(`auto-ghost: fell back to current monitor (${branch})`, {
      gameMonitor,
      monitorCount: monitors.length,
    });
  }
  if (!target) return;
  const rect = layoutWindowRect(
    layout,
    { x: target.position.x, y: target.position.y, width: target.size.width, height: target.size.height },
    target.scaleFactor,
  );
  // Moving first lets Windows apply the target monitor's DPI before the size lands; the second
  // move re-anchors right and bottom corners to the final size.
  await win.setPosition(new PhysicalPosition(rect.x, rect.y));
  await win.setSize(new PhysicalSize(rect.width, rect.height));
  await win.setPosition(new PhysicalPosition(rect.x, rect.y));
}

async function readLayout(opacity: number): Promise<GameLayout | null> {
  const win = getCurrentWindow();
  const [pos, outer, inner, scale, monitor] = await Promise.all([
    win.outerPosition(),
    win.outerSize(),
    win.innerSize(),
    win.scaleFactor(),
    currentMonitor(),
  ]);
  if (!monitor) return null;
  const corner = nearestCorner(
    { x: pos.x, y: pos.y, width: outer.width, height: outer.height },
    { x: monitor.position.x, y: monitor.position.y, width: monitor.size.width, height: monitor.size.height },
  );
  return {
    corner,
    x: Math.round((pos.x - monitor.position.x) / scale),
    y: Math.round((pos.y - monitor.position.y) / scale),
    width: Math.round(inner.width / scale),
    height: Math.round(inner.height / scale),
    opacity,
  };
}

/**
 * Video mini only. Turns ghost on when a game with auto-ghost takes focus and off when it leaves,
 * restores and saves that game's corner, size and opacity. Never opens the mini or starts playback.
 */
export function useAutoGhost({ settings, canGhost, ghostMode, setGhostMode }: Options) {
  const [gameState, setGameState] = useState<GameState>(EMPTY_GAME_STATE);
  const machineRef = useRef(INITIAL_AUTO_GHOST);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const canGhostRef = useRef(canGhost);
  canGhostRef.current = canGhost;
  const ghostModeRef = useRef(ghostMode);
  ghostModeRef.current = ghostMode;
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  /** Game the current ghost stretch belongs to; its layout is saved when ghost turns off. */
  const ghostGameRef = useRef<string | null>(null);

  const currentGame = findGame(settings, gameState.gameId);
  const ghostOpacity = currentGame?.layout?.opacity ?? clampMiniGhostOpacity(settings.miniGhostOpacity);
  const ghostOpacityRef = useRef(ghostOpacity);
  ghostOpacityRef.current = ghostOpacity;

  const dispatch = useCallback(
    (event: AutoGhostEvent) => {
      const { state, action } = autoGhostReducer(machineRef.current, event);
      machineRef.current = state;
      if (action === "off") {
        setGhostMode(false);
        return;
      }
      if (action !== "on" || !canGhostRef.current || ghostModeRef.current) return;
      ghostModeRef.current = true;
      const game = findGame(settingsRef.current, state.focusedGameId);
      setGhostMode(true);
      if (!game) return;
      const monitor = gameStateRef.current.monitor;
      void (async () => {
        const layout =
          game.layout ??
          (await defaultGhostLayout(clampMiniGhostOpacity(settingsRef.current.miniGhostOpacity)));
        await applyLayout(layout, monitor);
      })().catch((e) => console.error("auto-ghost layout restore failed", e));
    },
    [setGhostMode],
  );

  useEffect(() => {
    const unlisten = listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, (next) => {
      const prevFocused = machineRef.current.focusedGameId;
      gameStateRef.current = next;
      setGameState(next);
      const s = settingsRef.current;
      const focused = next.focused ? findGame(s, next.gameId) : null;
      const leaving = findGame(s, prevFocused);
      dispatch({
        type: "focus",
        gameId: focused?.id ?? null,
        canAutoGhost: Boolean(focused?.autoGhost) && canGhostRef.current,
        leavingAutoGhost: Boolean(leaving?.autoGhost),
      });
    });
    return () => void unlisten.then((un) => un());
  }, [dispatch]);

  const armed = canGhost && !gameState.ownForeground;
  const prevArmedRef = useRef(armed);
  useEffect(() => {
    const was = prevArmedRef.current;
    prevArmedRef.current = armed;
    if (was || !armed) return;
    const game = findGame(settingsRef.current, machineRef.current.focusedGameId);
    dispatch({ type: "eligible", canAutoGhost: Boolean(game?.autoGhost) });
  }, [armed, dispatch]);

  useEffect(() => {
    if (ghostMode && gameState.gameId) ghostGameRef.current = gameState.gameId;
  }, [ghostMode, gameState.gameId]);

  const prevGhostRef = useRef(ghostMode);
  useEffect(() => {
    const was = prevGhostRef.current;
    prevGhostRef.current = ghostMode;
    if (!was || ghostMode) return;
    const gameId = ghostGameRef.current;
    ghostGameRef.current = null;
    // Ghost also drops when the window shrinks out of the large layout; that size is not a layout.
    if (!gameId || !canGhostRef.current) return;
    const opacity = ghostOpacityRef.current;
    void readLayout(opacity)
      .then((layout) => {
        if (!layout) return;
        const record: GameLayoutSaveRecord = { gameId, layout };
        return pushPrivateRecord("game-layout-save", "main", GAME_LAYOUT_SAVE_EVENT, record);
      })
      .catch((e) => console.error("auto-ghost layout save failed", e));
  }, [ghostMode]);

  const noteManualToggle = useCallback(() => dispatch({ type: "manual" }), [dispatch]);

  return { ghostOpacity, noteManualToggle };
}
