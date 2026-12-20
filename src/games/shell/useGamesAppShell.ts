import { useEffect } from "react";
import type { RuforgeSettings } from "@/store/types";
import type { RuforgeNotificationAction } from "@/store/ruforgeStoreTypes";
import { wireGameDetectionHost } from "../lib/gameDetectionHost";
import { GAME_TABS } from "../lib/gamesRoute";
import { closeGamePage, setGameTab, useGamePage } from "../components/gamePageStore";
import { useExplorerGameScopeLifecycle } from "../hooks/useExplorerGameScope";
import { useGameOverlayDriver } from "../hooks/useGameOverlayDriver";
import { useGameOverlayHotkey } from "../hooks/useGameOverlayHotkey";
import { usePinnedGlanceHotkey } from "../hooks/usePinnedGlanceHotkey";
import { useGameIconsSync } from "../hooks/useGameIcons";

type Options = {
  /** False in mini windows so Explorer scope lifecycle stays main-only. */
  onMain: boolean;
  settings: RuforgeSettings;
  notify: (
    message: string,
    type?: "info" | "warning" | "error" | "progress",
    action?: RuforgeNotificationAction,
  ) => number;
  activeTab: string;
  /** Built outside `@games` so this module never imports `@/lib/hotkeys` (cycle with GAMES_HOTKEY_DEFS). */
  reportTakenChords: (chords: string[]) => void;
};

/**
 * Main-shell Games wiring: detection, hotkeys, overlay driver, Explorer scope, title-strip state.
 */
export function useGamesAppShell({
  onMain,
  settings,
  notify,
  activeTab,
  reportTakenChords,
}: Options) {
  useEffect(() => wireGameDetectionHost(), []);

  usePinnedGlanceHotkey({
    settings,
    notify,
    reportTakenChords,
  });
  useGameOverlayHotkey({
    settings,
    reportTakenChords,
  });
  useGameOverlayDriver(settings);
  useExplorerGameScopeLifecycle(onMain);
  useGameIconsSync();

  const gamePageKind = useGamePage((s) => s.page?.kind ?? null);
  const gameTab = useGamePage((s) => s.tab);
  const gameVideoCount = useGamePage((s) => s.videoCount);
  const gamesStrip = activeTab === "games" && gamePageKind !== null;
  const gamesStripTabs = gamesStrip
    ? (gamePageKind === "add" ? GAME_TABS.slice(0, 1) : GAME_TABS).map((t) => ({
        id: t.id,
        label: t.label,
        count: t.id === "videos" && gameVideoCount > 0 ? gameVideoCount : undefined,
        active: gameTab === t.id,
        pick: () => setGameTab(t.id),
      }))
    : null;

  return { gamesStrip, gamesStripTabs, closeGamePage };
}
