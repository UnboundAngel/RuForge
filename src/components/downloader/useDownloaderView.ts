import { useEffect, useRef, useCallback, useState } from "react";
import { arrayMove } from "@dnd-kit/sortable";
import { useAutoClear } from "../../hooks/useAutoClear";
import { open } from "@tauri-apps/plugin-dialog";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { browserContextForDownloaderUi } from "../../store/types";
import { jobHasDownloadTransferStarted } from "../../downloadQueue";
import { findLibraryDuplicate } from "../../duplicateDownload";
import { playlistItemKey, resolveAudioOnlyForPlaylistItem } from "../../playlistDownloadPlan";
import { playlistItemWatchUrl } from "../../youtubeUrl";
import { usePlaylistPreviewState } from "../../lib/playlistPreviewState";
import { usePlaylistHeroSize } from "./usePlaylistHeroSize";
import { usePlaylistRowSizeFill } from "./usePlaylistRowSizeFill";
import { useBatchQueue } from "./view/useBatchQueue";
import { useDownloadEnqueue, type QuickEnqueueHint } from "./view/useDownloadEnqueue";
import { useDownloadStart } from "./view/useDownloadStart";
import { useDownloadStartArming } from "./view/useDownloadStartArming";
import { useDownloaderClear } from "./view/useDownloaderClear";
import { useDownloaderReplay } from "./view/useDownloaderReplay";
import { useDuplicateChoiceDialog } from "./view/useDuplicateChoiceDialog";
import { useQueueRemoval } from "./view/useQueueRemoval";
import { useHeroDerivedState } from "./view/useHeroDerivedState";
import { useHeroMetadataLoader } from "./view/useHeroMetadataLoader";
import { useQuickEnqueue } from "./view/useQuickEnqueue";
import { useUrlField } from "./view/useUrlField";
import { useYtdlpUpdateStrip } from "./view/useYtdlpUpdateStrip";

export type DownloaderViewProps = {
  internalDir: string;
  storageFull: boolean;
};

export function useDownloaderView({
  internalDir,
  storageFull,
}: DownloaderViewProps) {
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const url = useRuforgeStore((s) => s.url);
  const urlSourceHint = useRuforgeStore((s) => s.urlSourceHint);
  const metadataLoading = useRuforgeStore((s) => s.metadataLoading);
  const progress = useRuforgeStore((s) => s.progress);
  const confirmPendingDownloadJob = useRuforgeStore((s) => s.confirmPendingDownloadJob);
  const setDownloaderFocusedJobId = useRuforgeStore((s) => s.setDownloaderFocusedJobId);
  const queueHydrateOrphanMetadata = useRuforgeStore((s) => s.queueHydrateOrphanMetadata);
  const skipDownloadJobAsLibraryDuplicate = useRuforgeStore(
    (s) => s.skipDownloadJobAsLibraryDuplicate,
  );
  const libraryScanRevision = useRuforgeStore((s) => s.libraryScanRevision);
  const videoInfo = useRuforgeStore((s) => s.videoInfo);
  const setVideoInfo = useRuforgeStore((s) => s.setVideoInfo);
  const metadataError = useRuforgeStore((s) => s.metadataError);
  const isFocused = useRuforgeStore((s) => s.isFocused);
  const ensureLibraryEntriesLoaded = useRuforgeStore((s) => s.ensureLibraryEntriesLoaded);
  const entries = useRuforgeStore((s) => s.entries);
  const anyDownloading = useRuforgeStore((s) =>
    s.downloadJobs.some((j) => j.status === "downloading"),
  );

  const batch = useBatchQueue(anyDownloading);
  const { batchQueueJobs, batchQueueActive, batchDownloadCarousel, batchIsHeldOnly } = batch;
  usePlaylistRowSizeFill(batchQueueActive);
  const storageBlocksNewDownloads = saveToInternal && storageFull;
  const [quickEnqueueHint, setQuickEnqueueHint] = useState<QuickEnqueueHint>(null);
  /** First Download click while metadata is still loading: show feedback, start when ready. */
  const [downloadStartPending, setDownloadStartPending] = useState(false);
  const pendingDownloadUrlRef = useRef<string | null>(null);
  const downloadStartInflightRef = useRef(false);
  const clearHeroAfterPlaylistRef = useRef<(() => void) | null>(null);
  const [playlistItemAudioOverrides, setPlaylistItemAudioOverrides] = useState<
    Record<string, boolean>
  >({});
  const ytdlpStrip = useYtdlpUpdateStrip();

  const previewState = usePlaylistPreviewState();
  const playlistListing = previewState.listing;
  const playlistExcluded = previewState.excluded;

  const derived = useHeroDerivedState({
    settingsRef,
    batchQueueJobs,
    batchQueueActive,
    anyDownloading,
    playlistExcluded,
    playlistItemAudioOverrides,
    downloadStartPending,
  });
  const { focusedJob, focusedJobId, focusShowsBigProgress, libraryDuplicate, heroAudioOnly } =
    derived;
  const showImmersiveDownload =
    focusShowsBigProgress ||
    (Boolean(batchDownloadCarousel) && !batchIsHeldOnly);

  const clearDownloadStartPending = useCallback(() => {
    pendingDownloadUrlRef.current = null;
    setDownloadStartPending(false);
  }, []);

  useEffect(() => {
    queueHydrateOrphanMetadata();
  }, [queueHydrateOrphanMetadata]);

  const { replaceDialogOpen, replaceDialogMatch, promptDuplicateChoice, handleDuplicateChoice } =
    useDuplicateChoiceDialog(url);

  useAutoClear(quickEnqueueHint, setQuickEnqueueHint, null, 2600);

  useEffect(() => {
    if (!url.startsWith("http")) return;
    // Scan on paste/URL entry so the soft duplicate warning can appear before Download.
    void ensureLibraryEntriesLoaded();
  }, [url, ensureLibraryEntriesLoaded]);

  /** Rows enqueued before library scan caught up: skip before yt-dlp starts (not after cancel). */
  useEffect(() => {
    if (!settings.skipDuplicatesAutomatically) return;
    const st = useRuforgeStore.getState();
    for (const j of st.downloadJobs) {
      if (j.approval === "manual") continue;
      if (j.status === "queued" || j.status === "paused") {
        if (!findLibraryDuplicate(j.url, st.entries)) continue;
        skipDownloadJobAsLibraryDuplicate(j.id);
        continue;
      }
      if (j.status === "downloading" && !jobHasDownloadTransferStarted(j)) {
        if (!findLibraryDuplicate(j.url, st.entries)) continue;
        skipDownloadJobAsLibraryDuplicate(j.id);
      }
    }
  }, [
    entries,
    libraryScanRevision,
    settings.skipDuplicatesAutomatically,
    skipDownloadJobAsLibraryDuplicate,
  ]);

  const handleBrowserChange = async (val: string) => {
    updateSetting("browserContext", val);
    if (val === "custom") {
      const selected = await open({
        multiple: false,
        filters: [{ name: "Text", extensions: ["txt"] }],
      });
      if (selected && typeof selected === "string") {
        updateSetting("cookieFile", selected);
      } else {
        updateSetting("browserContext", "");
      }
    }
  };

  const enqueue = useDownloadEnqueue({
    settingsRef,
    internalDir,
    storageBlocksNewDownloads,
    promptDuplicateChoice,
    setQuickEnqueueHint,
  });
  const { executeDownloadStart, handleDownloadClick } = useDownloadStart({
    settingsRef,
    internalDir,
    storageBlocksNewDownloads,
    libraryDuplicate,
    playlistItemAudioOverrides,
    downloadStartPending,
    setDownloadStartPending,
    pendingDownloadUrlRef,
    downloadStartInflightRef,
    promptDuplicateChoice,
    enqueue,
  });
  useDownloadStartArming({
    downloadStartPending,
    pendingDownloadUrlRef,
    downloadStartInflightRef,
    clearDownloadStartPending,
    playlistListing,
    executeDownloadStart,
    startDownloadForUrl: enqueue.startDownloadForUrl,
  });

  const urlField = useUrlField({
    settingsRef,
    storageBlocksNewDownloads,
    showUrlBubble: derived.showUrlBubble,
    setPlaylistItemAudioOverrides,
    enqueueDownloadOnly: enqueue.enqueueDownloadOnly,
  });
  const { setClipboardPastedHint, setClipboardOfferUrl } = urlField;
  const quick = useQuickEnqueue({
    settingsRef,
    storageBlocksNewDownloads,
    setQuickEnqueueHint,
    promptDuplicateChoice,
    enqueue,
    setPlaylistItemAudioOverrides,
    setClipboardPastedHint,
    setClipboardOfferUrl,
  });

  const togglePlaylistItemAudio = useCallback((itemKey: string, audioOnly: boolean) => {
    setPlaylistItemAudioOverrides((prev) => ({ ...prev, [itemKey]: audioOnly }));
  }, []);

  const reorderPlaylistItems = useCallback((from: number, to: number) => {
    const info = useRuforgeStore.getState().videoInfo;
    if (!info?.playlistItems || from === to) return;
    setVideoInfo({ ...info, playlistItems: arrayMove(info.playlistItems, from, to) });
  }, [setVideoInfo]);

  const { size: playlistSize, displayBytes: playlistHeroDisplayBytes } = usePlaylistHeroSize(
    videoInfo,
    playlistItemAudioOverrides,
    heroAudioOnly,
    playlistExcluded,
    previewState.sizeErrors,
  );

  const isPlaylistItemDuplicate = useCallback(
    (item: { id?: string; webpageUrl?: string }) => {
      const watch = playlistItemWatchUrl(item);
      if (!watch) return false;
      return Boolean(findLibraryDuplicate(watch, entries));
    },
    [entries],
  );

  const { handleClearUrl, handleStopActiveDownload } = useDownloaderClear({
    batch,
    urlField,
    quick,
    pendingDownloadUrlRef,
    downloadStartInflightRef,
    setDownloadStartPending,
    setPlaylistItemAudioOverrides,
    setQuickEnqueueHint,
    clearHeroAfterPlaylistRef,
  });

  const queueRemoval = useQueueRemoval({
    batchQueueJobs,
    batchShown: batch.batchQueuePlaylistView != null,
    batchTitle: batch.batchQueuePlaylistView?.title ?? null,
    focusedJob,
    setBatchQueueJobIds: batch.setBatchQueueJobIds,
    setBatchQueueSnapshots: batch.setBatchQueueSnapshots,
    handleClearUrl,
  });

  useDownloaderReplay({
    settingsRef,
    internalDir,
    promptDuplicateChoice,
    enqueue,
    handleDownloadClick,
    urlField,
    quick,
    setPlaylistItemAudioOverrides,
  });

  useHeroMetadataLoader({
    settingsRef,
    playlistItemAudioOverrides,
    setClipboardPastedHint,
    setClipboardOfferUrl,
    clearHeroAfterPlaylistRef,
  });

  return {
    settings,
    url,
    metadataLoading,
    progress,
    videoInfo,
    focusedJob,
    focusedJobId,
    metadataError,
    isFocused,
    replaceDialogOpen,
    replaceDialogMatch,
    clipboardPastedHint: urlField.clipboardPastedHint,
    urlSourceHint,
    clipboardOfferUrl: urlField.clipboardOfferUrl,
    urlBubbleCopied: urlField.urlBubbleCopied,
    showUrlBubble: derived.showUrlBubble,
    showMainUrlChip: derived.showMainUrlChip,
    showQueueAddToolbar: derived.showQueueAddToolbar,
    showTopLeftDownloaderChrome: derived.showTopLeftDownloaderChrome,
    showDuplicateBanner: derived.showDuplicateBanner,
    duplicateBannerAutoSkip: derived.duplicateBannerAutoSkip,
    libraryDuplicateTitle: derived.libraryDuplicateTitle,
    playlistDuplicateSummary: derived.playlistDuplicateSummary,
    playlistEnqueuePlan: derived.playlistEnqueuePlan,
    playlistHeroDisplayBytes,
    playlistSize,
    playlistListing,
    playlistExcluded,
    playlistAnchor: previewState.anchor,
    playlistSizeErrors: previewState.sizeErrors,
    playlistItemAudioOverrides,
    togglePlaylistItemAudio,
    reorderPlaylistItems,
    isPlaylistItemDuplicate,
    playlistItemKey,
    resolveAudioOnlyForPlaylistItem,
    queueBrowsingHidesUrlChrome: derived.queueBrowsingHidesUrlChrome,
    focusShowsBigProgress,
    anyDownloading,
    heroBackdropThumb: derived.heroBackdropThumb,
    showPrimaryDownload: derived.showPrimaryDownload,
    downloadStartPending,
    showHeroAudioToggle: derived.showHeroAudioToggle,
    heroAudioOnly,
    showAudioWarning: derived.showAudioWarning,
    toggleHeroAudio: derived.toggleHeroAudio,
    storageBlocksNewDownloads,
    setDownloaderFocusedJobId,
    confirmPendingDownloadJob,
    subLangsForDisplay: derived.subLangsForDisplay,
    urlChipLayoutTransition: derived.urlChipLayoutTransition,
    handleBrowserChange,
    handleDownloadClick: () => void handleDownloadClick(),
    handleStopActiveDownload,
    handleDuplicateChoice,
    handleUrlFocus: urlField.handleUrlFocus,
    handleUrlClick: urlField.handleUrlClick,
    handleUrlBlur: urlField.handleUrlBlur,
    urlInputRef: urlField.urlInputRef,
    handleUrlPaste: urlField.handleUrlPaste,
    applyClipboardOffer: urlField.applyClipboardOffer,
    handleUrlClipPaste: urlField.handleUrlClipPaste,
    handleUrlClipCopy: urlField.handleUrlClipCopy,
    handleClearUrl,
    ...queueRemoval,
    handleUrlChange: urlField.handleUrlChange,
    quickEnqueueHint,
    pinnedQuickEnqueueUrls: quick.pinnedQuickEnqueueUrls,
    batchQueueJobs,
    batchQueueActive,
    batchQueueJobIds: batch.batchQueueJobIds,
    batchDownloadCarousel,
    collectionDownloadCarousel: batchDownloadCarousel,
    showImmersiveDownload,
    batchQueuePlaylistView: batch.batchQueuePlaylistView,
    batchQueueSize: batch.batchQueueSize,
    toggleBatchQueueJobAudio: batch.toggleBatchQueueJobAudio,
    isBatchQueueJobDuplicate: batch.isBatchQueueJobDuplicate,
    removePinnedQuickEnqueueUrl: quick.removePinnedQuickEnqueueUrl,
    copyUrlToClipboard: quick.copyUrlToClipboard,
    handleQuickEnqueueFromClipboard: quick.handleQuickEnqueueFromClipboard,
    ...ytdlpStrip,
    browserContextUi: browserContextForDownloaderUi(settings.browserContext),
  };
}
