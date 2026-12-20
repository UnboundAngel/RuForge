import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import { listen } from "@tauri-apps/api/event";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isYouTubeVideoId } from "@/youtubeUrl";
import {
  MUSIC_EXPLORE_NOW_PLAYING_EVENT,
  MUSIC_EXPLORE_PAGE_CONTEXT_EVENT,
} from "@/explorerProfileScript";
import {
  classifyMusicExplorePageFromUrl,
  mergeMusicExplorePageContext,
  type MusicExplorePageContext,
  type MusicExplorePageContextPayload,
} from "@/lib/musicExplorePageContext";
import {
  cancelAllMusicExploreAutoSave,
  musicExploreWatchUrl,
  noteMusicExploreJobRemoved,
  runMusicExploreAutoSave,
  scheduleMusicExploreAutoSave,
  shouldMusicExploreAutoSave,
} from "@/lib/musicExploreAutoSave";
import { musicExploreAutoSaveQueue } from "@/lib/musicExploreAutoSaveQueue";
import { logMusicExploreNavigation } from "./musicExploreNav";

/** Emitted by the music webview on every navigation; carries the new URL. */
const MUSIC_EXPLORE_URL_EVENT = "music-explore-url";

/** Webview-to-shell events: current URL, page context and the auto-saved now-playing song. */
export function useMusicExploreEvents(
  setDockMinimized: Dispatch<SetStateAction<boolean>>,
  setDockPanelSession: Dispatch<SetStateAction<boolean>>,
) {
  const [currentMusicExploreUrl, setCurrentMusicExploreUrl] = useState("");
  const [musicExplorePageContext, setMusicExplorePageContext] = useState<MusicExplorePageContext>(
    () => classifyMusicExplorePageFromUrl(""),
  );

  useEffect(() => {
    let alive = true;
    let unlistenFn: (() => void) | undefined;
    void listen<string>(MUSIC_EXPLORE_URL_EVENT, (ev) => {
      if (!alive) return;
      const url = ev.payload ?? "";
      logMusicExploreNavigation("webview-url", { url });
      setCurrentMusicExploreUrl(url);
      // Only seed a URL-based context when the URL actually changed; the richer
      // page-context event (which carries kind/playlistUrl/pageTitle) takes precedence
      // and must not be overwritten when both events arrive for the same URL.
      setMusicExplorePageContext((prev) => {
        if (prev.url === url) {
          logMusicExploreNavigation("webview-url-context-unchanged", {
            url,
            kind: prev.kind,
            actionUrl: prev.actionUrl,
          });
          return prev;
        }
        const next = classifyMusicExplorePageFromUrl(url);
        logMusicExploreNavigation("webview-url-classified", {
          url,
          kind: next.kind,
          actionUrl: next.actionUrl,
          canDownloadPlaylist: next.canDownloadPlaylist,
          canPickTracks: next.canPickTracks,
        });
        return next;
      });
    }).then((fn) => {
      if (!alive) {
        fn();
        return;
      }
      unlistenFn = fn;
    });
    return () => {
      alive = false;
      unlistenFn?.();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let unlistenFn: (() => void) | undefined;
    void listen<MusicExplorePageContextPayload>(MUSIC_EXPLORE_PAGE_CONTEXT_EVENT, (ev) => {
      if (!alive) return;
      const payload = ev.payload;
      if (!payload?.url) {
        logMusicExploreNavigation("webview-page-context-empty", { payload });
        return;
      }
      logMusicExploreNavigation("webview-page-context", { payload });
      setCurrentMusicExploreUrl(payload.url);
      const merged = mergeMusicExplorePageContext(payload.url, payload);
      logMusicExploreNavigation("webview-page-context-merged", {
        url: merged.url,
        kind: merged.kind,
        pageTitle: merged.pageTitle,
        actionUrl: merged.actionUrl,
        canDownloadPlaylist: merged.canDownloadPlaylist,
        canPickTracks: merged.canPickTracks,
        hint: merged.hint,
      });
      setMusicExplorePageContext(merged);
    }).then((fn) => {
      if (!alive) {
        fn();
        return;
      }
      unlistenFn = fn;
    });
    return () => {
      alive = false;
      unlistenFn?.();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    let unlistenFn: (() => void) | undefined;
    void listen<{ videoId: string; title?: string | null }>(
      MUSIC_EXPLORE_NOW_PLAYING_EVENT,
      (ev) => {
        if (!alive) return;
        const { videoId, title } = ev.payload ?? {};
        if (!isYouTubeVideoId(videoId)) return;

        const store = useRuforgeStore.getState();
        if (store.settings.autoDownloadPlayingSongs === false) return;

        const early = musicExploreAutoSaveQueue(videoId, title);
        if (!shouldMusicExploreAutoSave(videoId, early.jobs(), early.inLibrary(musicExploreWatchUrl(videoId)))) {
          return;
        }

        scheduleMusicExploreAutoSave({ videoId, title }, (payload) => {
          if (!alive) return;
          if (!runMusicExploreAutoSave(payload.videoId, musicExploreAutoSaveQueue(payload.videoId, payload.title))) {
            return;
          }
          // Singles stay dock-only; do not expand the Explore download panel.
          setDockMinimized(true);
          setDockPanelSession(true);
        });
      },
    ).then((fn) => {
      if (!alive) {
        fn();
        return;
      }
      unlistenFn = fn;
    });
    return () => {
      alive = false;
      cancelAllMusicExploreAutoSave();
      unlistenFn?.();
    };
  }, [setDockMinimized, setDockPanelSession]);

  // Subscribed rather than selected so download progress events don't re-render the shell.
  useEffect(
    () =>
      useRuforgeStore.subscribe((s, prevState) => {
        const downloadJobs = s.downloadJobs;
        const prev = prevState.downloadJobs;
        if (downloadJobs === prev) return;
        for (const job of prev) {
          if (!downloadJobs.some((j) => j.id === job.id)) noteMusicExploreJobRemoved(job);
        }
      }),
    [],
  );

  return { currentMusicExploreUrl, musicExplorePageContext };
}
