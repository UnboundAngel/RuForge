import { useEffect, useRef, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { fetchVideoInfoWithTimeout } from "../../../downloadVideoInfoFetch";
import {
  cookieContextFromSettings,
  downloadJobMediaNeedsHydration,
  downloadJobSnapshotToVideoInfo,
  videoInfoToDownloadJobSnapshot,
  type DownloadJobMediaSnapshot,
} from "../../../downloadQueue";
import { snapshotWithResolvedFileSize, mergeVideoInfoFileSizes } from "../../../downloadJobFileSizes";
import {
  commitDownloadJobMetadataCache,
  downloadJobMetadataCacheKey,
  peekDownloadJobMetadataCache,
  peekDownloadJobMetadataCacheForHeroDisplay,
} from "../../../downloadQueueMetadataCache";
import { ytdlpVideoFormatForMetadata } from "../../../downloadFormat";
import { findLibraryDuplicate } from "../../../duplicateDownload";
import { buildPlaylistEnqueuePlan, isPlaylistDownloaderUrl } from "../../../playlistDownloadPlan";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import { fillHeroSizesInBackground } from "../heroSizeFill";
import {
  cancelHeroPlaylistStream,
  heroPlaylistStreamOwns,
  scheduleHeroPlaylistStream,
} from "../heroPlaylistStream";
import {
  heroHasMatchingJobPendingHydration,
  heroReuseJobSnapshot,
  jobsForHeroMetadataReuse,
  skipQueuedJobsForDuplicateHeroUrl,
} from "./heroReuse";

type HeroMetadataLoaderInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  playlistItemAudioOverrides: Record<string, boolean>;
  setClipboardPastedHint: Dispatch<SetStateAction<boolean>>;
  setClipboardOfferUrl: Dispatch<SetStateAction<string | null>>;
  clearHeroAfterPlaylistRef: MutableRefObject<(() => void) | null>;
};

/** Loads hero metadata for the URL bar: reuse from jobs and caches first, then the debounced fetch. */
export function useHeroMetadataLoader({
  settingsRef,
  playlistItemAudioOverrides,
  setClipboardPastedHint,
  setClipboardOfferUrl,
  clearHeroAfterPlaylistRef,
}: HeroMetadataLoaderInput) {
  const settings = useRuforgeStore((s) => s.settings);
  const url = useRuforgeStore((s) => s.url);
  const setDownloaderUrl = useRuforgeStore((s) => s.setDownloaderUrl);
  const setDownloaderMetadataLoading = useRuforgeStore((s) => s.setDownloaderMetadataLoading);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const restoreDownloadQueueFromSessionIfEmpty = useRuforgeStore(
    (s) => s.restoreDownloadQueueFromSessionIfEmpty,
  );
  const skipDownloadJobAsLibraryDuplicate = useRuforgeStore(
    (s) => s.skipDownloadJobAsLibraryDuplicate,
  );
  const setDownloaderFocusedJobId = useRuforgeStore((s) => s.setDownloaderFocusedJobId);
  const setVideoInfo = useRuforgeStore((s) => s.setVideoInfo);
  const setMetadataError = useRuforgeStore((s) => s.setMetadataError);
  const lastDupCheckLibraryScanRev = useRef<number | null>(null);
  const playlistItemAudioOverridesRef = useRef(playlistItemAudioOverrides);
  playlistItemAudioOverridesRef.current = playlistItemAudioOverrides;

  useEffect(() => {
    let active = true;
    let loadingOwned = false;
    setMetadataError(null);
    if (url.startsWith("http")) {
      const norm = url.trim();
      if (!isPlaylistDownloaderUrl(norm)) cancelHeroPlaylistStream();
      const preferredQuality = settingsRef.current.preferredQuality;
      const audioOnly = settingsRef.current.downloadAudioOnly;

      const applyHeroFromSnapshot = (snap: ReturnType<typeof videoInfoToDownloadJobSnapshot>) => {
        const resolved = snapshotWithResolvedFileSize(snap, audioOnly);
        setVideoInfo(downloadJobSnapshotToVideoInfo(resolved), {
          sourceUrl: norm,
          preferredQuality,
        });
        setMetadataError(null);
        setDownloaderMetadataLoading(false);
      };

      restoreDownloadQueueFromSessionIfEmpty();
      const st = useRuforgeStore.getState();

      if (isPlaylistDownloaderUrl(norm)) {
        // The stream belongs to the pasted link, so queue changes that re-run this effect leave it alone.
        const loaded =
          st.videoInfo?.isPlaylist && st.videoInfoUrl && youtubeUrlsMatch(norm, st.videoInfoUrl);
        if (loaded || heroPlaylistStreamOwns(norm)) {
          return () => {
            active = false;
          };
        }
        return scheduleHeroPlaylistStream(norm, preferredQuality, () =>
          clearHeroAfterPlaylistRef.current?.(),
        );
      }

      const jobs = jobsForHeroMetadataReuse(st.downloadJobs);
      if (
        st.videoInfo &&
        st.videoInfoUrl &&
        youtubeUrlsMatch(norm, st.videoInfoUrl) &&
        st.videoInfoPreferredQuality === preferredQuality
      ) {
        const snap = videoInfoToDownloadJobSnapshot(st.videoInfo, audioOnly);
        const hasDualSizes =
          (typeof st.videoInfo.fileSizeBytesAudio === "number" &&
            st.videoInfo.fileSizeBytesAudio > 0 &&
            typeof st.videoInfo.fileSizeBytesVideo === "number" &&
            st.videoInfo.fileSizeBytesVideo > 0) ||
          !downloadJobMediaNeedsHydration(snap);
        if (hasDualSizes && !downloadJobMediaNeedsHydration(snap)) {
          if (active) applyHeroFromSnapshot(snap);
          return () => {
            active = false;
          };
        }
      }

      const fillSizes = (seedSnap: DownloadJobMediaSnapshot) =>
        fillHeroSizesInBackground(norm, seedSnap, () => active);

      const jobSnap = heroReuseJobSnapshot(jobs, norm);
      if (jobSnap) {
        if (active) {
          applyHeroFromSnapshot(jobSnap);
          fillSizes(jobSnap);
        }
        return () => {
          active = false;
        };
      }

      const videoFormat = ytdlpVideoFormatForMetadata(preferredQuality);
      const displayCached = peekDownloadJobMetadataCacheForHeroDisplay(norm, videoFormat);
      if (displayCached) {
        if (active) {
          applyHeroFromSnapshot(displayCached);
          fillSizes(displayCached);
        }
        return () => {
          active = false;
        };
      }

      const cached = peekDownloadJobMetadataCache(norm, videoFormat);
      if (cached) {
        if (active) applyHeroFromSnapshot(cached);
        return () => {
          active = false;
        };
      }

      if (heroHasMatchingJobPendingHydration(jobs, norm)) {
        if (active) setDownloaderMetadataLoading(true);
        loadingOwned = true;
        return () => {
          active = false;
          if (loadingOwned) setDownloaderMetadataLoading(false);
        };
      }

      setDownloaderMetadataLoading(true);
      loadingOwned = true;
      const run = async (scheduledUrl: string) => {
        const norm = scheduledUrl.trim();
        try {
          if (settingsRef.current.skipDuplicatesAutomatically) {
            const rev = useRuforgeStore.getState().libraryScanRevision;
            let list = useRuforgeStore.getState().entries;
            if (
              lastDupCheckLibraryScanRev.current === null ||
              lastDupCheckLibraryScanRev.current !== rev
            ) {
              await useRuforgeStore
                .getState()
                .fetchEntries({ manageLoadingStart: false, skipPosterBackfill: true });
              if (!active) return;
              if (useRuforgeStore.getState().url.trim() !== norm) return;
              lastDupCheckLibraryScanRev.current = useRuforgeStore.getState().libraryScanRevision;
              list = useRuforgeStore.getState().entries;
            }
            if (!isPlaylistDownloaderUrl(norm)) {
              const dup = findLibraryDuplicate(norm, list);
              if (dup) {
                if (active && useRuforgeStore.getState().url.trim() === norm) {
                  skipQueuedJobsForDuplicateHeroUrl(norm, skipDownloadJobAsLibraryDuplicate);
                  setDownloaderUrl("");
                  setDownloaderFocusedJobId(null);
                  setVideoInfo(null);
                  setMetadataError(null);
                  setClipboardPastedHint(false);
                  setClipboardOfferUrl(null);
                  useRuforgeStore
                    .getState()
                    .notify("Duplicate detected, skipping per user settings.", "info");
                }
                return;
              }
            }
          }

          if (!active || useRuforgeStore.getState().url.trim() !== norm) return;
          const videoFormat = ytdlpVideoFormatForMetadata(
            settingsRef.current.preferredQuality,
          );
          const audioOnlyNow = settingsRef.current.downloadAudioOnly;
          const info = await fetchVideoInfoWithTimeout(
            norm,
            videoFormat,
            audioOnlyNow,
            cookieContextFromSettings(settingsRef.current),
          );
          if (active && useRuforgeStore.getState().url.trim() === norm) {
            const base = videoInfoToDownloadJobSnapshot(info, audioOnlyNow);
            const snap = mergeVideoInfoFileSizes(base, info, audioOnlyNow);
            const cacheKey = downloadJobMetadataCacheKey(norm, videoFormat);
            if (cacheKey) commitDownloadJobMetadataCache(cacheKey, snap);
            const heroInfo = downloadJobSnapshotToVideoInfo(snap);

            if (
              settingsRef.current.skipDuplicatesAutomatically &&
              heroInfo.isPlaylist &&
              heroInfo.playlistItems?.length
            ) {
              const plan = buildPlaylistEnqueuePlan(
                heroInfo.playlistItems,
                useRuforgeStore.getState().entries,
                playlistItemAudioOverridesRef.current,
                audioOnlyNow,
                true,
              );
              if (
                plan.toDownload.length === 0 &&
                plan.duplicates.length > 0
              ) {
                skipQueuedJobsForDuplicateHeroUrl(norm, skipDownloadJobAsLibraryDuplicate);
                setDownloaderUrl("");
                setDownloaderFocusedJobId(null);
                setVideoInfo(null);
                setMetadataError(null);
                setClipboardPastedHint(false);
                setClipboardOfferUrl(null);
                useRuforgeStore.getState().notify(
                  "All videos in this playlist are already in your library.",
                  "info",
                );
                return;
              }
            }

            setVideoInfo(heroInfo, {
              sourceUrl: norm,
              preferredQuality: settingsRef.current.preferredQuality,
            });
            setMetadataError(null);
          }
        } catch (e: unknown) {
          console.error(`[RuForge] get_video_info failed: ${e}`);
          if (active && useRuforgeStore.getState().url.trim() === norm) {
            setVideoInfo(null);
            setMetadataError(String(e));
          }
        } finally {
          if (active && loadingOwned) setDownloaderMetadataLoading(false);
        }
      };
      const timeoutId = setTimeout(() => {
        void run(useRuforgeStore.getState().url.trim());
      }, 500);
      return () => {
        active = false;
        clearTimeout(timeoutId);
        if (loadingOwned) setDownloaderMetadataLoading(false);
      };
    }
    cancelHeroPlaylistStream();
    setVideoInfo(null);
  }, [
    url,
    downloadJobs,
    settings.preferredQuality,
    settings.downloadAudioOnly,
    settings.browserContext,
    settings.cookieFile,
    setMetadataError,
    setDownloaderMetadataLoading,
    setVideoInfo,
    restoreDownloadQueueFromSessionIfEmpty,
    settingsRef,
    clearHeroAfterPlaylistRef,
    skipDownloadJobAsLibraryDuplicate,
    setDownloaderUrl,
    setDownloaderFocusedJobId,
    setClipboardPastedHint,
    setClipboardOfferUrl,
  ]);
}
