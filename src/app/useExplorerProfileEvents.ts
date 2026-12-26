import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { NavMode } from "@/store/types";
import { isTrustedExplorerUrl } from "@/lib/trustedMediaPath";
import {
  EXPLORER_PAUSE_MEDIA_SCRIPT,
  getEmbeddedExplorerWebview,
  hideLinuxExplorerSurface,
} from "@/explorerWebviewLifecycle";
import { releaseSurfaceWhenIdle } from "@/lib/idleSurfaceRelease";
import { resyncMusicExplore } from "@/components/music/shell/useMusicExploreWebviewSync";
import { isLinuxPlatform } from "@/platformPaths";
import {
  EXPLORER_YOUTUBE_PROFILE_EVENT,
  MUSIC_EXPLORE_WEBVIEW_LABEL,
  type ExplorerYouTubeProfilePayload,
} from "@/explorerProfileScript";
import {
  applyYoutubeProfileProbe,
  type YoutubeProfileSessionState,
} from "@/lib/youtubeProfileSession";
import {
  runBootProfileProbeIfNeeded,
  maybeScheduleIdentityFollowupProbe,
} from "@/lib/youtubeProfileProbeRunner";

export function useExplorerProfileEvents(navMode: NavMode, shellBlocked: boolean) {
  const setLastExplorerUrl = useRuforgeStore((s) => s.setLastExplorerUrl);
  const setYoutubeProfileSession = useRuforgeStore((s) => s.setYoutubeProfileSession);

  useEffect(() => {
    const unlisten = listen<string>("explorer-url", (event) => {
      if (isTrustedExplorerUrl(event.payload)) setLastExplorerUrl(event.payload);
    });
    return () => { void unlisten.then(f => f()); };
  }, [setLastExplorerUrl]);

  useEffect(() => {
    const unlisten = listen<ExplorerYouTubeProfilePayload>(
      EXPLORER_YOUTUBE_PROFILE_EVENT,
      (event) => {
        const payload = event.payload;
        const prev: YoutubeProfileSessionState = {
          status: useRuforgeStore.getState().youtubeSessionStatus,
          profile: useRuforgeStore.getState().youtubeExplorerProfile,
        };
        const next = applyYoutubeProfileProbe(payload, prev);
        const changed =
          next.status !== prev.status
          || next.profile?.displayName !== prev.profile?.displayName
          || next.profile?.avatarUrl !== prev.profile?.avatarUrl
          || next.profile?.channelHandle !== prev.profile?.channelHandle;
        if (changed) {
          setYoutubeProfileSession(next);
        }
        if (
          next.status === "signed-in"
          && next.profile?.avatarUrl
          && !next.profile?.channelHandle
          && !payload?.channelHandle
        ) {
          maybeScheduleIdentityFollowupProbe();
        }
      },
    );
    return () => { void unlisten.then((f) => f()); };
  }, [setYoutubeProfileSession]);

  useEffect(() => {
    if (shellBlocked) return;
    const status = useRuforgeStore.getState().youtubeSessionStatus;
    void runBootProfileProbeIfNeeded(status);
  }, [shellBlocked]);

  useEffect(() => {
    if (navMode === "music" || shellBlocked) return;
    void (async () => {
      try {
        await invoke("eval_in_webview", {
          label: MUSIC_EXPLORE_WEBVIEW_LABEL,
          script: EXPLORER_PAUSE_MEDIA_SCRIPT,
        });
      } catch {
        /* not mounted */
      }
      if (isLinuxPlatform()) {
        await hideLinuxExplorerSurface("music").catch(() => {});
        return;
      }
      const wv = await getEmbeddedExplorerWebview(MUSIC_EXPLORE_WEBVIEW_LABEL);
      if (wv) {
        try {
          await wv.hide();
        } catch {
          /* ok */
        }
        // Leaving Music hides MusicShell's effects, so its own idle release never runs.
        releaseSurfaceWhenIdle(MUSIC_EXPLORE_WEBVIEW_LABEL, resyncMusicExplore);
      }
    })();
  }, [navMode, shellBlocked]);
}
