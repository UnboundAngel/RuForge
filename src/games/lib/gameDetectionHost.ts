import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RuforgeSettings } from "@/store/types";
import {
  GAME_GLANCE_LAYOUT_SAVE_EVENT,
  GAME_LAYOUT_SAVE_EVENT,
  GAME_STATE_EVENT,
  normalizeGlanceLayout,
  normalizeLayout,
  type GameState,
} from "./games";
import type { GlanceLayoutSaveRecord } from "./glancePopoutHost";
import { listenPrivateQueue, listenPrivateState } from "@/lib/privateMailbox";
import { recordActivity } from "@/lib/activityLog";
import { closeGlancePopout } from "./glancePopoutHost";
import { autoAddInstalledGames } from "./installedGames";

const GAME_SESSION_CHUNK_MS = 2 * 60_000;

export type GameLayoutSaveRecord = { gameId: string; layout: unknown };

function configKey(settings: RuforgeSettings) {
  const games = settings.games
    .filter((g) => g.enabled)
    .map((g) => ({
      id: g.id,
      exe: g.exe,
      titlePattern: g.titlePattern ?? null,
      folders: g.folders ?? [],
      packageFamily: g.packageFamily ?? null,
    }));
  return { enabled: settings.gameDetectionEnabled, games };
}

/**
 * Main window only: keeps the Rust poller in step with Settings, warns about exclusive fullscreen,
 * and writes per-game layouts the mini player reports (the main store owns settings persistence).
 */
export function wireGameDetectionHost(): () => void {
  try {
    if (getCurrentWindow().label !== "main") return () => {};
  } catch {
    return () => {};
  }

  let lastConfig = "";
  const syncConfig = (settings: RuforgeSettings) => {
    const config = configKey(settings);
    const key = JSON.stringify(config);
    if (key === lastConfig) return;
    lastConfig = key;
    void invoke("game_detect_configure", config).catch((e) =>
      console.error("game_detect_configure failed", e),
    );
  };
  syncConfig(useRuforgeStore.getState().settings);
  const unsubscribe = useRuforgeStore.subscribe((s) => syncConfig(s.settings));

  // Games saved before folder matching existed get their install folder looked up once per launch of RuForge.
  const folderLookups = new Set<string>();
  const backfillFolders = (settings: RuforgeSettings) => {
    for (const g of settings.games) {
      if (!g.enabled || g.folders?.length || !g.steamAppId || folderLookups.has(g.id)) continue;
      folderLookups.add(g.id);
      void invoke<string[]>("game_install_resolve", { name: g.name, steamAppId: g.steamAppId, exePath: null })
        .then((folders) => {
          if (!folders.length) return;
          const { settings: current, updateSetting } = useRuforgeStore.getState();
          void updateSetting(
            "games",
            current.games.map((x) => (x.id === g.id && !x.folders?.length ? { ...x, folders } : x)),
          );
        })
        .catch((e) => console.error("game_install_resolve failed", e));
    }
  };
  backfillFolders(useRuforgeStore.getState().settings);
  const runAutoAdd = () =>
    void autoAddInstalledGames().catch((e) => console.error("Adding installed games failed", e));
  runAutoAdd();
  const unsubscribeBackfill = useRuforgeStore.subscribe((s) => {
    backfillFolders(s.settings);
    runAutoAdd();
  });

  const warnedSessions = new Set<string>();
  // Sessions are written in chunks so a crash or reload while a game runs loses at most one chunk.
  let activeGameSession: {
    gameId: string;
    gameName: string;
    session: number;
    chunkStart: number;
    counted: boolean;
  } | null = null;
  const flushGameSession = () => {
    const active = activeGameSession;
    if (!active) return;
    const now = Date.now();
    const durationSec = Math.max(0, (now - active.chunkStart) / 1000);
    if (durationSec < 1) return;
    recordActivity({
      kind: "game_session",
      gameId: active.gameId,
      gameName: active.gameName,
      startedAt: active.chunkStart,
      durationSec,
      ...(active.counted ? { continued: true } : {}),
    });
    active.counted = true;
    active.chunkStart = now;
  };
  const closeGameSession = () => {
    flushGameSession();
    activeGameSession = null;
  };
  const checkpoint = window.setInterval(flushGameSession, GAME_SESSION_CHUNK_MS);
  const onState = async (state: GameState) => {
    const { settings, notify } = useRuforgeStore.getState();
    if (state.gameId) {
      const game = settings.games.find((g) => g.id === state.gameId);
      const keySession = state.session;
      if (
        !activeGameSession ||
        activeGameSession.gameId !== state.gameId ||
        activeGameSession.session !== keySession
      ) {
        closeGameSession();
        activeGameSession = {
          gameId: state.gameId,
          gameName: game?.name ?? state.gameId,
          session: keySession,
          chunkStart: Date.now(),
          counted: false,
        };
      }
    } else {
      closeGameSession();
    }

    if (!state.gameId || !state.focused || !state.exclusiveFullscreen) return;
    const game = settings.games.find((g) => g.id === state.gameId);
    if (!game || !game.enabled || !game.autoGhost) return;
    const key = `${game.id}:${state.session}`;
    if (warnedSessions.has(key)) return;
    if (!(await WebviewWindow.getByLabel("mini").catch(() => null))) return;
    warnedSessions.add(key);
    notify(
      `${game.name} is in exclusive fullscreen. Switch it to borderless so your guide shows on top.`,
      "warning",
    );
  };

  const onLayoutSave = (record: GameLayoutSaveRecord) => {
    if (!record || typeof record.gameId !== "string") return;
    const layout = normalizeLayout(record.layout);
    if (!layout) return;
    const { settings, updateSetting } = useRuforgeStore.getState();
    if (!settings.games.some((g) => g.id === record.gameId)) return;
    void updateSetting(
      "games",
      settings.games.map((g) => (g.id === record.gameId ? { ...g, layout } : g)),
    );
  };

  const onGlanceLayoutSave = (record: GlanceLayoutSaveRecord) => {
    if (!record || typeof record.gameId !== "string") return;
    const glanceLayout = normalizeGlanceLayout(record.layout);
    if (!glanceLayout) return;
    const { settings, updateSetting } = useRuforgeStore.getState();
    if (!settings.games.some((g) => g.id === record.gameId)) return;
    void updateSetting(
      "games",
      settings.games.map((g) => (g.id === record.gameId ? { ...g, glanceLayout } : g)),
    );
  };

  const unlisteners = [
    listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, (s) => void onState(s)),
    listenPrivateQueue<GameLayoutSaveRecord>("game-layout-save", GAME_LAYOUT_SAVE_EVENT, onLayoutSave),
    listenPrivateQueue<GlanceLayoutSaveRecord>(
      "game-glance-layout-save",
      GAME_GLANCE_LAYOUT_SAVE_EVENT,
      onGlanceLayoutSave,
    ),
  ];

  const onMainClose = () => {
    flushGameSession();
    void closeGlancePopout();
  };
  window.addEventListener("beforeunload", onMainClose);

  return () => {
    window.clearInterval(checkpoint);
    closeGameSession();
    unsubscribe();
    unsubscribeBackfill();
    window.removeEventListener("beforeunload", onMainClose);
    void closeGlancePopout();
    for (const p of unlisteners) void p.then((un) => un());
  };
}
