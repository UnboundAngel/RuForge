import { useCallback, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  buildDownloadJobOptions,
  patchDownloadJobOptionsForAudio,
  resolveDownloadOutputDir,
} from "@/downloadQueue";
import {
  sanitizePlaylistFolderName,
  canonicalMusicYouTubeUrl,
  extractYouTubePlaylistId,
} from "@/youtubeUrl";
import { playlistFolderTitle, type MusicPlaylistPage, type MusicTrackInfo } from "@/lib/musicExploreTracks";
import {
  kickoffPlaylistDownloadSidecar,
  mergePlaylistSidecarMetadata,
  schedulePlaylistSidecarRootMetaBackfill,
  sidecarCoverNeedsHeal,
  sidecarMetadataFromHarvest,
  sidecarMetadataFromPlaylistPage,
  sidecarTracksFromMusicTrackInfo,
} from "@/lib/playlistDownloadSidecar";
import { usePlaylistSidecarByListUrl } from "@/hooks/usePlaylistSidecar";
import {
  MUSIC_EXPLORE_MAX_PLAYLIST_PAGES_PER_ACTION,
  throttleMusicExplorePageFetch,
} from "@/lib/ytdlpPageFetchThrottle";
import {
  harvestedTracklistAppliesToUrl,
  isHarvestTracklistComplete,
  harvestedTracklistToPlaylistPage,
} from "@/lib/musicExploreTracklistHarvest";
import type { MusicExplorePageContext } from "@/lib/musicExplorePageContext";
import { debugLog } from "@/debug/debugLog";

export function useExplorePlaylistDownload(currentUrl: string, pageContext: MusicExplorePageContext) {
  const settings = useRuforgeStore((s) => s.settings);
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const enqueueDownload = useRuforgeStore((s) => s.enqueueDownload);
  const releaseHeldDownloadJobs = useRuforgeStore((s) => s.releaseHeldDownloadJobs);
  const pumpDownloadQueue = useRuforgeStore((s) => s.pumpDownloadQueue);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const queueActive = downloadJobs.filter(
    (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
  ).length;

  const [downloadingPlaylist, setDownloadingPlaylist] = useState(false);

  // Track which playlist URLs were queued this session + folder name for queue matching.
  const downloadedUrlsRef = useRef(new Set<string>());
  const playlistFolderByCanonicalRef = useRef(new Map<string, string>());

  const playlistCanonicalUrl = (() => {
    const target = pageContext.actionUrl ?? currentUrl;
    const listId = extractYouTubePlaylistId(target);
    if (listId) return `https://music.youtube.com/playlist?list=${listId}`;
    return canonicalMusicYouTubeUrl(target) ?? (target.trim() || null);
  })();

  const isPlaylistQueued = Boolean(
    playlistCanonicalUrl && downloadedUrlsRef.current.has(playlistCanonicalUrl),
  );

  const playlistOutputFolder = playlistCanonicalUrl
    ? playlistFolderByCanonicalRef.current.get(playlistCanonicalUrl)
    : undefined;
  const isPlaylistDownloadingInQueue = Boolean(
    playlistOutputFolder
    && downloadJobs.some(
      (j) =>
        j.options.playlistOutputFolder === playlistOutputFolder
        && (j.status === "queued" || j.status === "downloading" || j.status === "paused"),
    ),
  );

  const playlistSidecarLookup = usePlaylistSidecarByListUrl(playlistCanonicalUrl);
  const isPlaylistCompleteOnDisk = playlistSidecarLookup?.sidecar.status === "complete";

  const isPlaylistDownloading = downloadingPlaylist || isPlaylistDownloadingInQueue;
  const isPlaylistInLibrary =
    (isPlaylistQueued || isPlaylistCompleteOnDisk) && !isPlaylistDownloading;

  const downloadPlaylist = useCallback(async (targetUrl: string) => {
    const listId = extractYouTubePlaylistId(targetUrl);
    const canonical = listId
      ? `https://music.youtube.com/playlist?list=${listId}`
      : (canonicalMusicYouTubeUrl(targetUrl) ?? targetUrl.trim());
    if (!canonical) return;
    const dir = resolveDownloadOutputDir(saveToInternal, outputDir, internalVault);
    const base = buildDownloadJobOptions(settings, dir);
    const opts = patchDownloadJobOptionsForAudio(base, true, settings);

    setDownloadingPlaylist(true);
    try {
      let folderName: string | undefined;
      let playlistTitle = pageContext.pageTitle?.trim() || "";
      let enqueuedTracks: MusicTrackInfo[] = [];
      let sidecarMetadata = sidecarMetadataFromHarvest(
        canonical,
        pageContext.harvestedTracklist,
        pageContext,
      );
      const harvest = pageContext.harvestedTracklist;
      const harvestReady =
        harvest != null
        && harvestedTracklistAppliesToUrl(harvest, canonical)
        && isHarvestTracklistComplete(harvest);

      if (harvestReady) {
        let title = pageContext.pageTitle?.trim() || undefined;
        if (!title) {
          await throttleMusicExplorePageFetch();
          try {
            const titlePage = await invoke<MusicPlaylistPage>("get_playlist_items_page", {
              url: canonical,
              offset: 0,
              limit: 1,
              browserCookies: settings.browserContext ?? null,
              cookieFile: settings.cookieFile ?? null,
            });
            title = titlePage.title?.trim() || undefined;
            sidecarMetadata = mergePlaylistSidecarMetadata(
              sidecarMetadata,
              sidecarMetadataFromPlaylistPage(titlePage, canonical),
            );
          } catch {
            /* title/cover root fetch is best-effort */
          }
        }
        folderName = sanitizePlaylistFolderName(
          playlistFolderTitle(title ?? null, canonical),
        );
        playlistTitle = title?.trim() || playlistFolderTitle(null, canonical);
        const page = harvestedTracklistToPlaylistPage(harvest, canonical, title ?? "");
        enqueuedTracks = page.items;
        page.items.forEach((track, i) => {
          enqueueDownload(
            track.url,
            { ...opts, playlistOutputFolder: folderName, playlistIndex: i + 1 },
            { title: track.title, approval: "held" },
          );
        });
      } else {
        // Harvest incomplete or mismatched, fall back to yt-dlp.
        let offset = 0;
        let hasMore = true;
        let pagesFetched = 0;
        let firstPageMetaCaptured = false;
        while (hasMore && pagesFetched < MUSIC_EXPLORE_MAX_PLAYLIST_PAGES_PER_ACTION) {
          await throttleMusicExplorePageFetch();
          const page = await invoke<MusicPlaylistPage>("get_playlist_items_page", {
            url: canonical,
            offset,
            limit: 50,
            browserCookies: settings.browserContext ?? null,
            cookieFile: settings.cookieFile ?? null,
          });
          pagesFetched += 1;
          if (!firstPageMetaCaptured) {
            sidecarMetadata = mergePlaylistSidecarMetadata(
              sidecarMetadata,
              sidecarMetadataFromPlaylistPage(page, canonical),
            );
            firstPageMetaCaptured = true;
          }
          if (!folderName) {
            const title = page.title ?? pageContext.pageTitle;
            folderName = sanitizePlaylistFolderName(
              playlistFolderTitle(title, canonical),
            );
            playlistTitle = title?.trim() || playlistFolderTitle(null, canonical);
          }
          enqueuedTracks.push(...page.items);
          for (let i = 0; i < page.items.length; i++) {
            const track = page.items[i];
            enqueueDownload(
              track.url,
              { ...opts, playlistOutputFolder: folderName, playlistIndex: offset + i + 1 },
              { title: track.title, approval: "held" },
            );
          }
          hasMore = page.hasMore;
          offset += page.items.length;
          if (!page.hasMore || page.items.length === 0) break;
        }
      }

      if (folderName && enqueuedTracks.length > 0) {
        await kickoffPlaylistDownloadSidecar({
          outputDir: dir,
          folderName,
          listUrl: canonical,
          title: playlistTitle,
          tracks: sidecarTracksFromMusicTrackInfo(enqueuedTracks),
          metadata: sidecarMetadata,
        }).catch((e) => {
          debugLog("music.explore-download", "warn", "playlist sidecar kickoff failed", e);
        });
        if (harvestReady && sidecarCoverNeedsHeal(sidecarMetadata.coverUrl)) {
          schedulePlaylistSidecarRootMetaBackfill({
            outputDir: dir,
            folderName,
            listUrl: canonical,
            browserCookies: settings.browserContext ?? null,
            cookieFile: settings.cookieFile ?? null,
            known: sidecarMetadata,
          });
        }
      }

      releaseHeldDownloadJobs();
      pumpDownloadQueue();
      downloadedUrlsRef.current.add(canonical);
      if (folderName) playlistFolderByCanonicalRef.current.set(canonical, folderName);
    } catch (e) {
      debugLog("music.explore-download", "warn", "download playlist error", e);
    } finally {
      setDownloadingPlaylist(false);
    }
  }, [
    enqueueDownload,
    outputDir,
    pageContext,
    pumpDownloadQueue,
    releaseHeldDownloadJobs,
    saveToInternal,
    internalVault,
    settings,
  ]);

  return { downloadPlaylist, isPlaylistDownloading, isPlaylistInLibrary, queueActive };
}
