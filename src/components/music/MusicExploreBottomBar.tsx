import { useCallback, useRef, useState } from "react";
import { Download, ListMusic, RefreshCw, Link2, Copy, Loader2, CloudDownload, Check, CheckCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useAutoClear } from "@/hooks/useAutoClear";
import {
  buildDownloadJobOptions,
  patchDownloadJobOptionsForAudio,
  resolveDownloadOutputDir,
} from "@/downloadQueue";
import {
  sanitizePlaylistFolderName,
  canonicalMusicYouTubeUrl,
  resolveMusicExplorePasteUrl,
  isMusicYouTubePlaylistUrl,
  extractYouTubePlaylistId,
} from "@/youtubeUrl";
import { invoke } from "@tauri-apps/api/core";
import { cn } from "@/lib/utils";
import { RippleBtn } from "./MusicRippleButton";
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
import { EXPLORE_BAR_BTN, ExploreBarFrame, ExploreBarPasteForm } from "@/components/ui/ExploreBar";

type Props = {
  shellBlack?: boolean;
  currentUrl: string;
  pageContext: MusicExplorePageContext;
  pasteMode: boolean;
  onPickTracks: () => void;
  onActivatePaste: () => void;
  onDeactivatePaste: () => void;
  onPasteUrlReady: (url: string) => void;
  onReload: () => void;
};

function pageKindLabel(kind: MusicExplorePageContext["kind"]): string {
  switch (kind) {
    case "home": return "Home";
    case "search": return "Search";
    case "library": return "Library";
    case "playlist": return "Playlist";
    case "watch": return "Song";
    case "browse": return "Browse";
    case "artist": return "Artist";
    case "album": return "Album";
    case "channel": return "Channel";
    default: return "Explore";
  }
}

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

export function MusicExploreBottomBar({
  shellBlack = false,
  currentUrl,
  pageContext,
  pasteMode,
  onPickTracks,
  onActivatePaste,
  onDeactivatePaste,
  onPasteUrlReady,
  onReload,
}: Props) {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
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
  const [copied, setCopied] = useState(false);
  useAutoClear(copied, setCopied, false, 1600);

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
        // Harvest incomplete or mismatched — fall back to yt-dlp.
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
    pageContext.actionUrl,
    pageContext.harvestedTracklist,
    pageContext.pageTitle,
    pumpDownloadQueue,
    releaseHeldDownloadJobs,
    saveToInternal,
    internalVault,
    settings,
  ]);

  const handleDownloadPlaylist = useCallback(() => {
    const target = pageContext.actionUrl ?? currentUrl;
    const hasListId =
      Boolean(target && (isMusicYouTubePlaylistUrl(target) || extractYouTubePlaylistId(target)));

    if (hasListId && target) {
      void downloadPlaylist(target);
      return;
    }

    onPickTracks();
  }, [currentUrl, downloadPlaylist, onPickTracks, pageContext.actionUrl]);

  const copyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
    } catch { /* ok */ }
  };

  const btn = EXPLORE_BAR_BTN;

  const showDownloadPlaylist =
    pageContext.kind === "playlist" || pageContext.canDownloadPlaylist;
  const showPickTracks =
    pageContext.canPickTracks && pageContext.kind !== "playlist";
  const contextLabel = pageContext.pageTitle
    ? `${pageKindLabel(pageContext.kind)} · ${pageContext.pageTitle}`
    : pageKindLabel(pageContext.kind);

  return (
    <ExploreBarFrame
      theme="music"
      label={contextLabel}
      className={shellBlack ? "bg-[color:var(--music-bg)]" : undefined}
      paste={
        pasteMode ? (
          <ExploreBarPasteForm
            theme="music"
            placeholder="music.youtube.com URL"
            resolve={resolveMusicExplorePasteUrl}
            onResolved={onPasteUrlReady}
            onCancel={onDeactivatePaste}
          />
        ) : null
      }
    >
      {showDownloadPlaylist && (
        <RippleBtn
          type="button"
          onClick={handleDownloadPlaylist}
          disabled={isPlaylistDownloading}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip={
            isPlaylistDownloading
              ? "Downloading tracks from this playlist"
              : isPlaylistInLibrary
                ? "Re-download this playlist"
                : pageContext.canDownloadPlaylist
                  ? "Download every track in this playlist"
                  : "Open the download panel for this playlist"
          }
          style={{
            color: isPlaylistInLibrary
              ? "var(--music-text-secondary)"
              : "var(--music-text-primary)",
          }}
        >
          {isPlaylistDownloading ? (
            <Loader2 size={15} className="animate-spin" style={{ color: "var(--music-accent)" }} />
          ) : isPlaylistInLibrary ? (
            <CheckCheck size={15} style={{ color: "var(--music-accent)" }} />
          ) : (
            <Download size={15} style={{ color: "var(--music-accent)" }} />
          )}
          <span>
            {isPlaylistDownloading
              ? "Playlist downloading"
              : isPlaylistInLibrary
                ? "Playlist in library"
                : `Download playlist${queueActive > 0 ? ` (${queueActive})` : ""}`}
          </span>
        </RippleBtn>
      )}

      {showPickTracks && (
        <RippleBtn
          type="button"
          onClick={onPickTracks}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip="Browse and pick tracks to download"
        >
          <ListMusic size={15} />
          <span>Pick tracks</span>
        </RippleBtn>
      )}

      {pageContext.kind === "playlist" && pageContext.canDownloadPlaylist && (
        <RippleBtn
          type="button"
          onClick={onPickTracks}
          className={cn(btn, "rf-music-tooltip-anchor")}
          data-tooltip="Choose individual tracks"
        >
          <ListMusic size={15} />
          <span>Pick individual</span>
        </RippleBtn>
      )}

      <RippleBtn
        type="button"
        onClick={onActivatePaste}
        className={cn(btn, "rf-music-tooltip-anchor")}
        data-tooltip="Paste link"
      >
        <Link2 size={15} />
        <span>Paste link</span>
      </RippleBtn>

      <RippleBtn
        type="button"
        onClick={onReload}
        className={cn(btn, "rf-music-tooltip-anchor")}
        data-tooltip="Reload page"
      >
        <RefreshCw size={15} />
        <span>Reload</span>
      </RippleBtn>

      <div className="ml-auto flex items-center gap-0.5">
        <RippleBtn
          type="button"
          onClick={() => void updateSetting("autoDownloadPlayingSongs", settings.autoDownloadPlayingSongs === false)}
          className={cn(btn, "rf-music-tooltip-anchor gap-1.5")}
          data-tooltip={settings.autoDownloadPlayingSongs !== false ? "Auto-save on — click to disable" : "Auto-save off — click to enable"}
          style={{
            color: settings.autoDownloadPlayingSongs !== false
              ? "var(--music-accent)"
              : "var(--music-text-secondary)",
          }}
        >
          <CloudDownload size={15} />
          <span>Auto-save</span>
        </RippleBtn>

        {currentUrl && (
          <RippleBtn
            type="button"
            onClick={() => void copyUrl()}
            className={cn(btn, "rf-music-tooltip-anchor")}
            data-tooltip={copied ? "Copied!" : "Copy page URL"}
          >
            <AnimatePresence mode="wait" initial={false}>
              {copied ? (
                <motion.span
                  key="check"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.13 }}
                  style={{ display: "flex", color: "var(--music-accent)" }}
                >
                  <Check size={15} />
                </motion.span>
              ) : (
                <motion.span
                  key="copy"
                  initial={{ scale: 0.6, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  transition={{ duration: 0.13 }}
                  style={{ display: "flex" }}
                >
                  <Copy size={15} />
                </motion.span>
              )}
            </AnimatePresence>
            <span>{copied ? "Copied" : "Copy URL"}</span>
          </RippleBtn>
        )}
      </div>
    </ExploreBarFrame>
  );
}
