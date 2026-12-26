import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  MUSIC_EXPLORE_INIT_SCRIPT,
  MUSIC_EXPLORE_NOW_PLAYING_INSTALL,
  MUSIC_EXPLORE_WEBVIEW_LABEL,
} from "@/explorerProfileScript";
import { MUSIC_EXPLORE_PAGE_CONTEXT_INSTALL } from "@/explorerProfileScript/pageContextInstall";
import {
  EXPLORER_WATCHED_EVENT,
  EXPLORER_WATCHED_VIDEO_INSTALL,
} from "@/explorerProfileScript/watchedVideoInstall";
import { explorerSurfaceLabel } from "@/explorerWebviewLifecycle";
import { readLiveExplorerUrl } from "@/components/navigation/explorerDownload";
import { runMusicExploreAutoSave } from "@/lib/musicExploreAutoSave";
import { musicExploreAutoSaveQueue } from "@/lib/musicExploreAutoSaveQueue";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { extractYouTubeVideoId, isYouTubeDotComWatchPageUrl } from "@/youtubeUrl";

async function injectPageScripts(label: string): Promise<void> {
  const scripts =
    label === MUSIC_EXPLORE_WEBVIEW_LABEL
      ? [MUSIC_EXPLORE_INIT_SCRIPT, MUSIC_EXPLORE_PAGE_CONTEXT_INSTALL, MUSIC_EXPLORE_NOW_PLAYING_INSTALL]
      : label === explorerSurfaceLabel()
        ? [EXPLORER_WATCHED_VIDEO_INSTALL]
        : [];
  for (const script of scripts) {
    await invoke("eval_in_webview", { label, script });
  }
}

/** The event comes from a remote page, so it must match the page the Explorer is really on. */
export async function saveWatchedVideo(videoId: string, title?: string | null): Promise<void> {
  if (!useRuforgeStore.getState().settings.autoDownloadWatchedVideos) return;
  const url = await readLiveExplorerUrl();
  if (!isYouTubeDotComWatchPageUrl(url) || extractYouTubeVideoId(url) !== videoId) return;
  runMusicExploreAutoSave(videoId, musicExploreAutoSaveQueue(videoId, title, false));
}

/** Installs the page scripts on every load of the YouTube webviews, and auto-saves watched videos. */
export function useRemotePageScripts(): void {
  useEffect(() => {
    const loaded = listen<string>("remote-page-loaded", (event) => {
      void injectPageScripts(event.payload).catch(() => {
        /* webview closed between the load and the eval */
      });
    });
    const watched = listen<{ videoId?: string; title?: string | null }>(EXPLORER_WATCHED_EVENT, (event) => {
      const { videoId, title } = event.payload ?? {};
      if (typeof videoId === "string") void saveWatchedVideo(videoId, title).catch(() => {});
    });
    return () => {
      void loaded.then((off) => off());
      void watched.then((off) => off());
    };
  }, []);
}
