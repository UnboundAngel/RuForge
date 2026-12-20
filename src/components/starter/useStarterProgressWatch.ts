import { useEffect } from "react";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { chapterOwnsFirstListen } from "@/components/music/chapter/musicChapterSession";
import { statsGrantStarter } from "@/lib/activityStats";
import { beginStarterSession, isStarterDone, markStarterDone } from "@/lib/starterProgress";
import { scheduleShortcutsHint } from "@/components/tips/laterHints";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { toolsMissing, useToolsInstallStore } from "@/store/toolsInstallStore";
import { hasFinishedDownload, hasUserPlaylist } from "./starterSignals";

type RuforgeState = ReturnType<typeof useRuforgeStore.getState>;

/** Each check bails on a reference compare, so nothing scans unless its own slice actually changed. */
function checkStore(s: RuforgeState, prev: RuforgeState | null): void {
  if (!isStarterDone("first-download") && (!prev || s.downloadJobs !== prev.downloadJobs || s.entries !== prev.entries)) {
    // Upgraders already have a library; a fresh install earns it from a finished job.
    if (hasFinishedDownload(s.downloadJobs) || flattenGalleryScanToMediaFiles(s.entries).length > 0) {
      markStarterDone("first-download");
    }
  }
  if (!isStarterDone("music-listen") && s.navMode === "music" && s.playingFile && !chapterOwnsFirstListen()) {
    markStarterDone("music-listen");
  }
  if (
    !isStarterDone("playlist") &&
    (!prev || s.virtualPlaylistRecords !== prev.virtualPlaylistRecords) &&
    hasUserPlaylist(s.virtualPlaylistRecords)
  ) {
    markStarterDone("playlist");
    // Video playlists never reach the activity log; music ones are counted there too, and repeats are a no-op.
    statsGrantStarter("starter:playlist").catch((e) => console.error("stats_grant_starter failed", e));
  }
}

/**
 * Starter boot for App.tsx: counts the launch, ticks quests off real app state and queues the shortcuts hint.
 * Only the main window does any of it; mini players are the same app in another webview.
 */
export function useStarterBoot(mainWindow: boolean): void {
  if (mainWindow) beginStarterSession();
  useEffect(() => (mainWindow ? scheduleShortcutsHint() : undefined), [mainWindow]);
  useEffect(() => {
    if (!mainWindow) return;
    checkStore(useRuforgeStore.getState(), null);
    const unStore = useRuforgeStore.subscribe(checkStore);

    const checkTools = (status: ReturnType<typeof useToolsInstallStore.getState>["status"]) => {
      if (status && !toolsMissing(status)) markStarterDone("tools");
    };
    checkTools(useToolsInstallStore.getState().status);
    const unTools = useToolsInstallStore.subscribe((s, prev) => {
      if (s.status !== prev.status && !isStarterDone("tools")) checkTools(s.status);
    });
    return () => {
      unStore();
      unTools();
    };
  }, [mainWindow]);
}
