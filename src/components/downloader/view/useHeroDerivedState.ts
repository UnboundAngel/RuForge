import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { findLibraryDuplicate } from "../../../duplicateDownload";
import type { DownloadJob } from "../../../downloadQueue";
import { buildPlaylistEnqueuePlan } from "../../../playlistDownloadPlan";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { effectiveDownloadSubLangs, type RuforgeSettings } from "../../../store/types";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import { URL_PACER_EASE } from "../downloaderConstants";

type HeroDerivedInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  batchQueueJobs: readonly DownloadJob[];
  batchQueueActive: boolean;
  anyDownloading: boolean;
  playlistExcluded: ReadonlySet<string>;
  playlistItemAudioOverrides: Record<string, boolean>;
  downloadStartPending: boolean;
};

export function useHeroDerivedState({
  settingsRef,
  batchQueueJobs,
  batchQueueActive,
  anyDownloading,
  playlistExcluded,
  playlistItemAudioOverrides,
  downloadStartPending,
}: HeroDerivedInput) {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const url = useRuforgeStore((s) => s.url);
  const metadataLoading = useRuforgeStore((s) => s.metadataLoading);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const setDownloadJobAudioOnly = useRuforgeStore((s) => s.setDownloadJobAudioOnly);
  const videoInfo = useRuforgeStore((s) => s.videoInfo);
  const videoInfoUrl = useRuforgeStore((s) => s.videoInfoUrl);
  const entries = useRuforgeStore((s) => s.entries);
  const focusedJobId = useRuforgeStore((s) => s.focusedJobId);
  const focusedJob = useRuforgeStore((s) => {
    if (!s.focusedJobId) return null;
    return s.downloadJobs.find((j) => j.id === s.focusedJobId) ?? null;
  });
  const focusShowsBigProgress = focusedJob?.status === "downloading";

  const showUrlBubble = useMemo(
    () =>
      Boolean(
        videoInfo &&
          !metadataLoading &&
          !anyDownloading &&
          url.startsWith("http") &&
          !(focusedJobId && focusedJob && !youtubeUrlsMatch(url, focusedJob.url)),
      ),
    [videoInfo, metadataLoading, anyDownloading, url, focusedJobId, focusedJob],
  );

  /** Hide URL bar / browser strip when browsing a queue row that is not the hero URL field. */
  const queueBrowsingHidesUrlChrome = useMemo(
    () =>
      Boolean(
        focusedJobId &&
          focusedJob &&
          downloadJobs.length > 0 &&
          (!url.trim() || !youtubeUrlsMatch(url, focusedJob.url)),
      ),
    [focusedJobId, focusedJob, url, downloadJobs.length],
  );

  const hasQueuedOrPausedJobs = useMemo(
    () =>
      downloadJobs.some((j) => j.status === "queued" || j.status === "paused"),
    [downloadJobs],
  );

  /**
   * Top-left paperclip / pinned chips / "Queue another", after hero metadata lands
   * (`showUrlBubble`), or when a restored queue has queued/paused rows with an empty bar.
   */
  const showQueueAddToolbar = useMemo(
    () => Boolean(!anyDownloading && (hasQueuedOrPausedJobs || showUrlBubble)),
    [anyDownloading, hasQueuedOrPausedJobs, showUrlBubble],
  );

  const showTopLeftDownloaderChrome = useMemo(
    () => Boolean(showUrlBubble || showQueueAddToolbar),
    [showUrlBubble, showQueueAddToolbar],
  );

  /** Paperclip chip only when the bar URL still matches the queue or an unstaged hero preview. */
  const showMainUrlChip = useMemo(() => {
    const trimmed = url.trim();
    if (!trimmed.startsWith("http")) return false;
    if (metadataLoading) return false;
    if (downloadJobs.some((j) => youtubeUrlsMatch(j.url, trimmed))) return true;
    if (focusedJob && youtubeUrlsMatch(focusedJob.url, trimmed)) return true;
    return Boolean(
      videoInfo &&
        videoInfoUrl &&
        youtubeUrlsMatch(trimmed, videoInfoUrl),
    );
  }, [url, downloadJobs, focusedJob, videoInfo, videoInfoUrl, metadataLoading]);

  const libraryDuplicate = useMemo(() => {
    if (!url.startsWith("http")) return null;
    if (videoInfo?.isPlaylist) return null;
    return findLibraryDuplicate(url, entries);
  }, [url, entries, videoInfo?.isPlaylist]);

  const libraryDuplicateTitle = useMemo(() => {
    const file = libraryDuplicate?.file;
    if (!file) return null;
    const t =
      file.canonicalTitle?.trim() ||
      file.name?.trim() ||
      "";
    return t || null;
  }, [libraryDuplicate]);

  /** Queued/paused row tied to hero (focused job or URL bar match). */
  const heroEditableJob = useMemo(() => {
    const movable = (j: (typeof downloadJobs)[number]) =>
      j.status === "queued" || j.status === "paused";
    if (focusedJob && movable(focusedJob)) return focusedJob;
    const bar = url.trim();
    if (!bar.startsWith("http")) return null;
    return (
      downloadJobs.find((j) => movable(j) && youtubeUrlsMatch(j.url, bar)) ?? null
    );
  }, [focusedJob, downloadJobs, url]);

  const heroAudioOnly = heroEditableJob
    ? heroEditableJob.options.audioOnly === true
    : settings.downloadAudioOnly === true;

  const playlistEnqueuePlan = useMemo(() => {
    if (!videoInfo?.isPlaylist || !videoInfo.playlistItems?.length) return null;
    return buildPlaylistEnqueuePlan(
      videoInfo.playlistItems,
      entries,
      playlistItemAudioOverrides,
      heroAudioOnly,
      settings.skipDuplicatesAutomatically,
      playlistExcluded,
    );
  }, [
    playlistExcluded,
    videoInfo,
    entries,
    playlistItemAudioOverrides,
    heroAudioOnly,
    settings.skipDuplicatesAutomatically,
  ]);

  const playlistDuplicateSummary = useMemo(() => {
    if (!playlistEnqueuePlan || playlistEnqueuePlan.duplicates.length === 0) {
      return null;
    }
    const n = playlistEnqueuePlan.duplicates.length;
    const total = playlistEnqueuePlan.totalResolved;
    return `${n} of ${total} already in library`;
  }, [playlistEnqueuePlan]);

  const showDuplicateBanner =
    !batchQueueActive &&
    Boolean(libraryDuplicate) &&
    !videoInfo?.isPlaylist &&
    url.startsWith("http") &&
    !focusShowsBigProgress;
  const duplicateBannerAutoSkip = settings.skipDuplicatesAutomatically;
  const subLangsForDisplay = effectiveDownloadSubLangs(settings);
  const urlChipLayoutTransition = { layout: { duration: 0.55, ease: URL_PACER_EASE } } as const;

  const heroBackdropThumb = useMemo(() => {
    const fromJob = focusedJob?.metadata?.thumbnail?.trim();
    if (fromJob) return fromJob;
    if (!focusedJob && videoInfo?.thumbnail) return videoInfo.thumbnail.trim();
    return "";
  }, [focusedJob, videoInfo]);

  /** Keep Download clickable while metadata loads; click arms a pending start. */
  const showPrimaryDownload = useMemo(() => {
    if (focusShowsBigProgress) return false;
    if (downloadStartPending) return true;
    if (batchQueueActive && !anyDownloading) {
      return batchQueueJobs.length > 0;
    }
    if (videoInfo?.isPlaylist && playlistEnqueuePlan) {
      return playlistEnqueuePlan.toDownload.length > 0;
    }
    if (!focusedJob) {
      return url.startsWith("http");
    }
    const barTrimmed = url.trim();
    const queueRowIsDownloadTarget =
      !barTrimmed || youtubeUrlsMatch(url, focusedJob.url);
    if (queueRowIsDownloadTarget) {
      return focusedJob.status === "queued" || focusedJob.status === "paused";
    }
    return url.startsWith("http");
  }, [
    videoInfo,
    focusedJob,
    url,
    focusShowsBigProgress,
    playlistEnqueuePlan,
    batchQueueJobs,
    batchQueueActive,
    anyDownloading,
    downloadStartPending,
  ]);

  const showHeroAudioToggle = useMemo(() => {
    if (batchQueueActive) return false;
    if (focusShowsBigProgress) return false;
    if (heroEditableJob) return true;
    if (metadataLoading || downloadStartPending) return false;
    return Boolean(videoInfo && url.startsWith("http"));
  }, [
    metadataLoading,
    focusShowsBigProgress,
    heroEditableJob,
    videoInfo,
    url,
    batchQueueActive,
    downloadStartPending,
  ]);

  const [showAudioWarning, setShowAudioWarning] = useState(false);
  const audioWarningTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const toggleHeroAudio = useCallback(() => {
    let becomingAudioOnly = false;
    if (heroEditableJob) {
      becomingAudioOnly = !(heroEditableJob.options.audioOnly === true);
      setDownloadJobAudioOnly(heroEditableJob.id, becomingAudioOnly);
    } else {
      becomingAudioOnly = !settingsRef.current.downloadAudioOnly;
      void updateSetting("downloadAudioOnly", becomingAudioOnly);
    }

    if (becomingAudioOnly) {
      // Trigger temporary warning chip on the URL bar icon
      setShowAudioWarning(true);
      if (audioWarningTimeoutRef.current) clearTimeout(audioWarningTimeoutRef.current);
      audioWarningTimeoutRef.current = setTimeout(() => setShowAudioWarning(false), 3000);
    } else {
      // Clear warning immediately if switching back to video
      setShowAudioWarning(false);
      if (audioWarningTimeoutRef.current) {
        clearTimeout(audioWarningTimeoutRef.current);
        audioWarningTimeoutRef.current = null;
      }
    }
  }, [heroEditableJob, setDownloadJobAudioOnly, updateSetting, settingsRef]);

  useEffect(() => {
    return () => {
      if (audioWarningTimeoutRef.current) clearTimeout(audioWarningTimeoutRef.current);
    };
  }, []);

  return {
    focusedJob,
    focusedJobId,
    focusShowsBigProgress,
    showUrlBubble,
    queueBrowsingHidesUrlChrome,
    showQueueAddToolbar,
    showTopLeftDownloaderChrome,
    showMainUrlChip,
    libraryDuplicate,
    libraryDuplicateTitle,
    heroAudioOnly,
    playlistEnqueuePlan,
    playlistDuplicateSummary,
    showDuplicateBanner,
    duplicateBannerAutoSkip,
    subLangsForDisplay,
    urlChipLayoutTransition,
    heroBackdropThumb,
    showPrimaryDownload,
    showHeroAudioToggle,
    showAudioWarning,
    toggleHeroAudio,
  };
}
