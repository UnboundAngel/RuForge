import { invoke } from "@tauri-apps/api/core";
import { useEffect, useRef } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  EMPTY_GAME_STATE,
  GAME_STATE_EVENT,
  type GameState,
} from "../lib/games";
import type { GameOverlayStatePayload } from "../lib/gameOverlayEvents";
import {
  applyGameOverlayAction,
  closeGameOverlay,
  fetchGameOverlaySession,
  gameOverlayIsOpen,
  listenGameOverlayAction,
  listenGameOverlayArrange,
  pushGameOverlayState,
} from "../lib/gameOverlayHost";
import { openGlancePopout, syncGlancePopoutPin } from "../lib/glancePopoutHost";
import { matchGuidesGame, type GameGuides, type GuidesFetch, type GuidesIndex } from "../lib/guides";
import {
  getMainPlaybackBridge,
  subscribeMainPlaybackBridge,
} from "@/lib/mainPlaybackBridge";
import { allItems } from "@/notifications/selectors";
import { isMiniOwner } from "@/lib/activityTypes";
import { listenPrivateState } from "@/lib/privateMailbox";
import { isLinuxPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RuforgeSettings } from "@/store/types";

function isMainWindow(): boolean {
  try {
    return getCurrentWindow().label === "main";
  } catch {
    return false;
  }
}

const ACTIVE_DOWNLOAD = new Set(["queued", "downloading", "paused", "waiting"]);

async function loadGlancePanel(
  settings: RuforgeSettings,
  gameState: GameState,
): Promise<GameOverlayStatePayload["glance"]> {
  if (!gameState.focused || !gameState.gameId || !settings.gameDetectionEnabled) {
    return { gameId: "", gameName: "", pinned: null, resources: [] };
  }
  const game = settings.games.find((g) => g.id === gameState.gameId && g.enabled);
  if (!game) {
    return { gameId: "", gameName: "", pinned: null, resources: [] };
  }
  try {
    const index = await invoke<GuidesFetch<GuidesIndex>>("guides_index", { force: false });
    const entry = matchGuidesGame(game, index.data.games);
    if (!entry) {
      return {
        gameId: game.id,
        gameName: game.name,
        pinned: game.pinnedResource ?? null,
        resources: game.pinnedResource
          ? [{ url: game.pinnedResource.url, name: game.pinnedResource.name, pinned: true }]
          : [],
      };
    }
    const file = await invoke<GuidesFetch<GameGuides>>("guides_game", {
      slug: entry.slug,
      force: false,
    });
    const pinnedUrl = game.pinnedResource?.url ?? null;
    const resources = file.data.sections.flatMap((section) =>
      section.resources.map((r) => ({
        url: r.url,
        name: r.name,
        pinned: pinnedUrl === r.url,
      })),
    );
    return {
      gameId: game.id,
      gameName: game.name,
      pinned: game.pinnedResource ?? null,
      resources,
    };
  } catch {
    return {
      gameId: game.id,
      gameName: game.name,
      pinned: game.pinnedResource ?? null,
      resources: [],
    };
  }
}

function buildNowPlaying(): GameOverlayStatePayload["nowPlaying"] {
  const st = useRuforgeStore.getState();
  const owner = st.activityOwner;
  const file =
    isMiniOwner(owner) ? st.activityHandoff?.file ?? null : st.playingFile;
  if (!file) return null;
  const bridge = getMainPlaybackBridge();
  const source = isMiniOwner(owner) ? owner : "main";
  return {
    title: file.name || "Now playing",
    paused: bridge?.paused ?? true,
    hasNext: Boolean(bridge?.hasNextInQueue),
    source,
  };
}

function buildDownloads(): GameOverlayStatePayload["downloads"] {
  const jobs = useRuforgeStore.getState().downloadJobs;
  return jobs
    .filter((j) => ACTIVE_DOWNLOAD.has(j.status))
    .slice(0, 8)
    .map((j) => ({
      id: j.id,
      title: j.title || j.metadata?.title || "Download",
      percent:
        typeof j.progress?.percentage === "number" && Number.isFinite(j.progress.percentage)
          ? j.progress.percentage
          : null,
      status: j.status,
    }));
}

function buildNotifications(): GameOverlayStatePayload["notifications"] {
  return allItems()
    .slice(0, 8)
    .map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: n.subtitle,
      read: n.read,
      createdAt: n.createdAt,
    }));
}

/**
 * Main only: pushes overlay panel state while the overlay is open, and applies actions from it.
 */
export function useGameOverlayDriver(settings: RuforgeSettings): void {
  // Linux builds stub the overlay; polling it every 800ms there would only spin.
  const onMain = isMainWindow() && !isLinuxPlatform();
  const gameStateRef = useRef<GameState>(EMPTY_GAME_STATE);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const openRef = useRef(false);
  const focusPanelRef = useRef<string | null>(null);
  const arrangeRef = useRef(true);

  useEffect(() => {
    if (!onMain) return;
    const unlisten = listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, (next) => {
      gameStateRef.current = next;
    });
    return () => void unlisten.then((u) => u());
  }, [onMain]);

  useEffect(() => {
    if (!onMain) return;
    let cancelled = false;
    let timer: number | null = null;

    const push = async () => {
      if (cancelled) return;
      const open = await gameOverlayIsOpen();
      openRef.current = open;
      if (!open) return;
      const session = await fetchGameOverlaySession();
      if (session?.focusPanel) focusPanelRef.current = session.focusPanel;
      arrangeRef.current = session?.arrangeMode ?? arrangeRef.current;
      const glance = await loadGlancePanel(settingsRef.current, gameStateRef.current);
      const payload: GameOverlayStatePayload = {
        nowPlaying: buildNowPlaying(),
        downloads: buildDownloads(),
        notifications: buildNotifications(),
        glance,
        focusPanel: focusPanelRef.current,
        arrangeMode: arrangeRef.current,
      };
      await pushGameOverlayState(payload);
    };

    const schedule = () => {
      if (timer != null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        void push();
      }, 120);
    };

    void push();
    const unSubJobs = useRuforgeStore.subscribe(schedule);
    const unBridge = subscribeMainPlaybackBridge(schedule);
    const unAction = listenGameOverlayAction((action) => {
      void (async () => {
        if (action.type === "openGlance") {
          const game = gameStateRef.current;
          const record = settingsRef.current.games.find((g) => g.id === game.gameId);
          if (!record) return;
          await openGlancePopout({
            gameId: record.id,
            gameName: record.name,
            url: action.url,
            name: action.name,
            accent:
              typeof settingsRef.current.accentColor === "string"
                ? settingsRef.current.accentColor
                : "#9ad4b2",
            glanceLayout: record.glanceLayout,
            gameMonitor: game.monitor,
          });
          return;
        }
        if (action.type === "pinGlance" || action.type === "unpinGlance") {
          const gameId = gameStateRef.current.gameId;
          if (!gameId) return;
          const games = useRuforgeStore.getState().settings.games.map((g) => {
            if (g.id !== gameId) return g;
            if (action.type === "unpinGlance") {
              const { pinnedResource: _drop, ...rest } = g;
              return rest;
            }
            if (!action.url.startsWith("https://")) return g;
            return { ...g, pinnedResource: { url: action.url, name: action.name } };
          });
          void useRuforgeStore.getState().updateSetting("games", games);
          void syncGlancePopoutPin(
            gameId,
            action.type === "pinGlance" && action.url.startsWith("https://")
              ? { url: action.url, name: action.name }
              : null,
          );
          schedule();
          return;
        }
        await applyGameOverlayAction(action);
        schedule();
      })().catch((e) => console.error("overlay action failed", e));
    });
    const unArrange = listenGameOverlayArrange(() => {
      // Arrange event also fires when locking (active=false) while the overlay stays open.
      void fetchGameOverlaySession().then((session) => {
        if (session) arrangeRef.current = session.arrangeMode;
        schedule();
      });
    });
    const poll = window.setInterval(() => {
      void gameOverlayIsOpen().then((open) => {
        if (open !== openRef.current) {
          openRef.current = open;
          schedule();
        } else if (open) {
          void fetchGameOverlaySession().then((session) => {
            if (session) arrangeRef.current = session.arrangeMode;
            schedule();
          });
        }
      });
    }, 800);

    return () => {
      cancelled = true;
      unSubJobs();
      unBridge();
      void unAction.then((u) => u());
      void unArrange.then((u) => u());
      if (timer != null) window.clearTimeout(timer);
      window.clearInterval(poll);
      if (openRef.current) void closeGameOverlay();
    };
  }, [onMain]);
}
