import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { cancelHeroPlaylistStream } from "../heroPlaylistStream";
import type { QuickEnqueueHint } from "./useDownloadEnqueue";
import type { useBatchQueue } from "./useBatchQueue";
import type { useQuickEnqueue } from "./useQuickEnqueue";
import type { useUrlField } from "./useUrlField";

type DownloaderClearInput = {
  batch: Pick<
    ReturnType<typeof useBatchQueue>,
    "batchQueueJobIds" | "setBatchQueueJobIds" | "setBatchQueueSnapshots"
  >;
  urlField: Pick<
    ReturnType<typeof useUrlField>,
    "setClipboardPastedHint" | "setClipboardOfferUrl" | "clipboardReadGenRef" | "clearUrlBubbleCopied"
  >;
  quick: Pick<ReturnType<typeof useQuickEnqueue>, "setPinnedQuickEnqueueUrls">;
  pendingDownloadUrlRef: MutableRefObject<string | null>;
  downloadStartInflightRef: MutableRefObject<boolean>;
  setDownloadStartPending: Dispatch<SetStateAction<boolean>>;
  setPlaylistItemAudioOverrides: Dispatch<SetStateAction<Record<string, boolean>>>;
  setQuickEnqueueHint: Dispatch<SetStateAction<QuickEnqueueHint>>;
  clearHeroAfterPlaylistRef: MutableRefObject<(() => void) | null>;
};

export function useDownloaderClear({
  batch: { batchQueueJobIds, setBatchQueueJobIds, setBatchQueueSnapshots },
  urlField: { setClipboardPastedHint, setClipboardOfferUrl, clipboardReadGenRef, clearUrlBubbleCopied },
  quick: { setPinnedQuickEnqueueUrls },
  pendingDownloadUrlRef,
  downloadStartInflightRef,
  setDownloadStartPending,
  setPlaylistItemAudioOverrides,
  setQuickEnqueueHint,
  clearHeroAfterPlaylistRef,
}: DownloaderClearInput) {
  const setDownloaderUrl = useRuforgeStore((s) => s.setDownloaderUrl);
  const setDownloaderUrlSourceHint = useRuforgeStore((s) => s.setDownloaderUrlSourceHint);
  const setDownloaderMetadataLoading = useRuforgeStore((s) => s.setDownloaderMetadataLoading);
  const setDownloaderFocusedJobId = useRuforgeStore((s) => s.setDownloaderFocusedJobId);
  const removeDownloadJob = useRuforgeStore((s) => s.removeDownloadJob);
  const setVideoInfo = useRuforgeStore((s) => s.setVideoInfo);
  const setMetadataError = useRuforgeStore((s) => s.setMetadataError);

  clearHeroAfterPlaylistRef.current = () => {
    cancelHeroPlaylistStream();
    pendingDownloadUrlRef.current = null;
    setDownloadStartPending(false);
    setDownloaderUrl("");
    setVideoInfo(null);
    setPlaylistItemAudioOverrides({});
  };

  const handleClearUrl = useCallback(() => {
    cancelHeroPlaylistStream();
    clipboardReadGenRef.current += 1;
    setDownloaderUrl("");
    setDownloaderFocusedJobId(null);
    setVideoInfo(null);
    setMetadataError(null);
    setDownloaderMetadataLoading(false);
    setDownloaderUrlSourceHint(null);
    setClipboardPastedHint(false);
    setClipboardOfferUrl(null);
    setPlaylistItemAudioOverrides({});
    clearUrlBubbleCopied();
    setQuickEnqueueHint(null);
    setPinnedQuickEnqueueUrls([]);
    pendingDownloadUrlRef.current = null;
    setDownloadStartPending(false);
    downloadStartInflightRef.current = false;
    // Clear stages the whole held review queue, not only the bar URL match.
    for (const job of useRuforgeStore.getState().downloadJobs) {
      if (job.status === "queued" && job.approval === "held") {
        void removeDownloadJob(job.id);
      }
    }
    setBatchQueueJobIds(null);
    setBatchQueueSnapshots({});
  }, [
    setDownloaderUrl,
    setDownloaderFocusedJobId,
    setVideoInfo,
    setMetadataError,
    setDownloaderMetadataLoading,
    setDownloaderUrlSourceHint,
    clearUrlBubbleCopied,
    removeDownloadJob,
    clipboardReadGenRef,
    setClipboardPastedHint,
    setClipboardOfferUrl,
    setPlaylistItemAudioOverrides,
    setQuickEnqueueHint,
    setPinnedQuickEnqueueUrls,
    pendingDownloadUrlRef,
    setDownloadStartPending,
    downloadStartInflightRef,
    setBatchQueueJobIds,
    setBatchQueueSnapshots,
  ]);

  const handleStopActiveDownload = useCallback(() => {
    pendingDownloadUrlRef.current = null;
    setDownloadStartPending(false);
    downloadStartInflightRef.current = false;
    const st = useRuforgeStore.getState();
    const active = st.downloadJobs.filter(
      (j) =>
        j.status === "queued" ||
        j.status === "downloading" ||
        j.status === "paused",
    );
    const batchIds =
      batchQueueJobIds && batchQueueJobIds.length > 1 ? batchQueueJobIds : null;
    const focused = st.focusedJobId
      ? active.find((j) => j.id === st.focusedJobId)
      : null;
    const targets = batchIds
      ? active.filter((j) => batchIds.includes(j.id))
      : focused
        ? [focused]
        : active.filter((j) => j.status === "downloading").length > 0
          ? active.filter((j) => j.status === "downloading")
          : active;
    setBatchQueueJobIds(null);
    setBatchQueueSnapshots({});
    for (const job of targets) {
      void removeDownloadJob(job.id, { manual: true });
    }
  }, [
    batchQueueJobIds,
    removeDownloadJob,
    pendingDownloadUrlRef,
    setDownloadStartPending,
    downloadStartInflightRef,
    setBatchQueueJobIds,
    setBatchQueueSnapshots,
  ]);

  return { handleClearUrl, handleStopActiveDownload };
}
