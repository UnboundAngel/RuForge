import { useState, useCallback, useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { cookieContextFromSettings } from "@/downloadQueue";
import {
  isMusicYouTubePlaylistUrl,
  canonicalMusicYouTubeUrl,
  isMusicYouTubeUrl,
  classifyMusicExploreUrl,
  resolveMusicExplorePasteUrl,
  extractYouTubeVideoId,
  canonicalYouTubeWatchUrl,
  youtubeThumbnailUrl,
} from "@/youtubeUrl";
import { fetchVideoInfoWithTimeout } from "@/downloadVideoInfoFetch";
import { ytdlpVideoFormatForMetadata } from "@/downloadFormat";
import {
  playlistFolderTitle,
  type MusicBrowseResult,
  type MusicPlaylistInfo,
  type MusicTrackInfo,
} from "@/lib/musicExploreTracks";
import type { MusicExploreShelfLink } from "@/lib/musicExplorePageContext";
import type { MusicExploreHarvestedTracklist } from "@/lib/musicExploreTracklistHarvest";
import {
  tryPlaylistPageFromHarvest,
  waitForCompleteHarvestPlaylist,
} from "@/lib/musicExploreTracklistHarvest";
import { getCachedMusicExplorePlaylist } from "@/lib/musicExplorePlaylistCache";
import { invokePlaylistItemsPage, mergeShelfLinksIntoBrowse } from "./playlistFetch";
import { useLoadAllRemaining } from "./useLoadAllRemaining";
import { usePlaylistPhaseActions } from "./usePlaylistPhaseActions";
import type { Phase } from "./panelTypes";

const PANEL_LOAD_DEBOUNCE_MS = 500;
const INITIAL_PLAYLIST_BATCH = 50;

type LoaderInput = {
  url: string;
  shelfLinks: MusicExploreShelfLink[];
  harvestedTracklist: MusicExploreHarvestedTracklist | null;
  pageTitle: string | null;
  webviewHarvestUrls: readonly string[];
  setSelected: Dispatch<SetStateAction<Set<string>>>;
  clearSelection: () => void;
};

export function useExplorePanelLoader({
  url,
  shelfLinks,
  harvestedTracklist,
  pageTitle,
  webviewHarvestUrls,
  setSelected,
  clearSelection,
}: LoaderInput) {
  const settings = useRuforgeStore((s) => s.settings);

  const [phase, setPhase] = useState<Phase>(url ? { kind: "loading", url } : { kind: "idle" });
  const abortRef = useRef<AbortController | null>(null);
  const harvestedTracklistRef = useRef(harvestedTracklist);
  useEffect(() => {
    harvestedTracklistRef.current = harvestedTracklist;
  }, [harvestedTracklist]);
  const webviewHarvestUrlsRef = useRef(webviewHarvestUrls);
  useEffect(() => {
    webviewHarvestUrlsRef.current = webviewHarvestUrls;
  }, [webviewHarvestUrls]);

  const { removeCompletedFromPlaylist, applyPlaylistPhase } = usePlaylistPhaseActions(
    setPhase,
    setSelected,
    harvestedTracklist,
  );

  // Destructure only the settings fields that affect doLoad so unrelated setting changes
  // (theme, volume, etc.) don't trigger a panel reload via the [url, doLoad] effect.
  const { preferredQuality, browserContext, cookieFile } = settings;
  const doLoad = useCallback(async (rawUrl: string) => {
    const canonical =
      resolveMusicExplorePasteUrl(rawUrl) ??
      canonicalMusicYouTubeUrl(rawUrl) ??
      rawUrl.trim();
    if (!canonical) return;

    const kind = classifyMusicExploreUrl(canonical) ?? classifyMusicExploreUrl(rawUrl);
    if (!kind) {
      setPhase({
        kind: "error",
        message: "Paste a music.youtube.com artist, album, playlist, or track URL.",
      });
      return;
    }

    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    if (kind === "playlist" || isMusicYouTubePlaylistUrl(canonical)) {
      const playlistTitle = pageTitle?.trim() || playlistFolderTitle(null, canonical);
      const harvestedPage = await waitForCompleteHarvestPlaylist(
        () => harvestedTracklistRef.current,
        canonical,
        playlistTitle,
        ac.signal,
        () => webviewHarvestUrlsRef.current,
      );
      if (harvestedPage) {
        if (ac.signal.aborted) return;
        clearSelection();
        applyPlaylistPhase(
          playlistFolderTitle(harvestedPage.title ?? pageTitle, canonical),
          canonical,
          harvestedPage,
        );
        return;
      }

      const cached = getCachedMusicExplorePlaylist(canonical);
      if (cached) {
        if (ac.signal.aborted) return;
        clearSelection();
        applyPlaylistPhase(
          cached.playlistTitle,
          cached.playlistUrl,
          {
            items: cached.items,
            hasMore: cached.hasMore,
            total: cached.total,
          },
          true,
        );
        return;
      }
    }

    setPhase({ kind: "loading", url: canonical });
    clearSelection();

    try {
      if (kind === "playlist" || isMusicYouTubePlaylistUrl(canonical)) {
        const page = await invokePlaylistItemsPage(
          canonical,
          0,
          INITIAL_PLAYLIST_BATCH,
          browserContext ?? null,
          cookieFile ?? null,
        );
        if (ac.signal.aborted) return;
        applyPlaylistPhase(
          playlistFolderTitle(page.title ?? pageTitle, canonical),
          canonical,
          page,
        );
        return;
      }

      if (kind === "watch") {
        const watchUrl = canonicalYouTubeWatchUrl(canonical) ?? canonical;
        const videoId = extractYouTubeVideoId(watchUrl);
        if (!videoId) {
          setPhase({ kind: "error", message: "Could not read a track id from that URL." });
          return;
        }

        let track: MusicTrackInfo = {
          id: videoId,
          title: videoId,
          url: watchUrl,
          duration: null,
          thumbnail: youtubeThumbnailUrl(videoId),
          artist: null,
          album: null,
        };

        try {
          const videoFormat = ytdlpVideoFormatForMetadata(settings.preferredQuality);
          const info = await fetchVideoInfoWithTimeout(watchUrl, videoFormat, true, {
            ...cookieContextFromSettings(settings),
          });
          if (ac.signal.aborted) return;
          track = {
            id: videoId,
            title: info.title?.trim() || videoId,
            url: watchUrl,
            duration: info.duration > 0 ? info.duration : null,
            thumbnail: info.thumbnail || track.thumbnail,
            artist: info.uploader || info.channel || null,
            album: null,
          };
        } catch {
          if (ac.signal.aborted) return;
        }

        setPhase({
          kind: "playlist",
          playlistTitle: track.title,
          playlistUrl: watchUrl,
          items: [track],
          fetchedCount: 1,
          visibleCount: 1,
          hasMore: false,
          total: 1,
          loadingMore: false,
        });
        return;
      }

      if (kind === "browse" || isMusicYouTubeUrl(canonical)) {
        const harvestedBrowsePage = tryPlaylistPageFromHarvest(
          harvestedTracklist,
          canonical,
          pageTitle?.trim() || playlistFolderTitle(null, canonical),
        );
        if (harvestedBrowsePage) {
          if (ac.signal.aborted) return;
          applyPlaylistPhase(
            playlistFolderTitle(harvestedBrowsePage.title ?? pageTitle, canonical),
            canonical,
            harvestedBrowsePage,
          );
          return;
        }

        const result = mergeShelfLinksIntoBrowse(
          await invoke<MusicBrowseResult>("get_music_browse_info", {
            url: canonical,
            browserCookies: browserContext ?? null,
            cookieFile: cookieFile ?? null,
          }),
          shelfLinks,
        );
        if (ac.signal.aborted) return;
        setPhase({ kind: "browse", result, url: canonical });
        return;
      }

      setPhase({
        kind: "error",
        message: "Paste a music.youtube.com artist, album, playlist, or track URL.",
      });
    } catch (e) {
      if (ac.signal.aborted) return;
      setPhase({ kind: "error", message: String(e) });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyPlaylistPhase, preferredQuality, browserContext, cookieFile, shelfLinks, harvestedTracklist, pageTitle]);

  const openPlaylist = useCallback(async (pl: MusicPlaylistInfo) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;

    const playlistTitle = playlistFolderTitle(pl.title, pl.url);
    const harvestedPage = await waitForCompleteHarvestPlaylist(
      () => harvestedTracklistRef.current,
      pl.url,
      playlistTitle,
      ac.signal,
      () => webviewHarvestUrlsRef.current,
    );
    if (harvestedPage) {
      if (ac.signal.aborted) return;
      clearSelection();
      applyPlaylistPhase(playlistTitle, pl.url, harvestedPage);
      return;
    }

    const cached = getCachedMusicExplorePlaylist(pl.url);
    if (cached) {
      if (ac.signal.aborted) return;
      clearSelection();
      applyPlaylistPhase(
        cached.playlistTitle,
        cached.playlistUrl,
        {
          items: cached.items,
          hasMore: cached.hasMore,
          total: cached.total,
        },
        true,
      );
      return;
    }

    setPhase({ kind: "loading", url: pl.url });
    clearSelection();

    try {
      const page = await invokePlaylistItemsPage(
        pl.url,
        0,
        INITIAL_PLAYLIST_BATCH,
        browserContext ?? null,
        cookieFile ?? null,
      );
      if (ac.signal.aborted) return;
      const title = playlistFolderTitle(page.title ?? pl.title, pl.url);
      applyPlaylistPhase(title, pl.url, page);
    } catch (e) {
      if (ac.signal.aborted) return;
      setPhase({ kind: "error", message: String(e) });
    }
  }, [applyPlaylistPhase, browserContext, cookieFile, clearSelection]);

  const loadAllRemaining = useLoadAllRemaining(phase, setPhase, browserContext, cookieFile);

  useEffect(() => {
    if (!url.trim()) {
      abortRef.current?.abort();
      setPhase({ kind: "idle" });
      clearSelection();
      return;
    }
    const timer = window.setTimeout(() => {
      void doLoad(url);
    }, PANEL_LOAD_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [url, doLoad, clearSelection]);

  return { phase, openPlaylist, loadAllRemaining, removeCompletedFromPlaylist };
}
