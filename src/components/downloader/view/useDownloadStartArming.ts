import { useEffect, type MutableRefObject } from "react";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import type { useDownloadEnqueue } from "./useDownloadEnqueue";
import type { useDownloadStart } from "./useDownloadStart";

type DownloadStartArmingInput = {
  downloadStartPending: boolean;
  pendingDownloadUrlRef: MutableRefObject<string | null>;
  downloadStartInflightRef: MutableRefObject<boolean>;
  clearDownloadStartPending: () => void;
  playlistListing: boolean;
  executeDownloadStart: ReturnType<typeof useDownloadStart>["executeDownloadStart"];
  startDownloadForUrl: ReturnType<typeof useDownloadEnqueue>["startDownloadForUrl"];
};

/** Follows a pending Download click until the queue or hero metadata can carry it. */
export function useDownloadStartArming({
  downloadStartPending,
  pendingDownloadUrlRef,
  downloadStartInflightRef,
  clearDownloadStartPending,
  playlistListing,
  executeDownloadStart,
  startDownloadForUrl,
}: DownloadStartArmingInput) {
  const url = useRuforgeStore((s) => s.url);
  const metadataLoading = useRuforgeStore((s) => s.metadataLoading);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const videoInfo = useRuforgeStore((s) => s.videoInfo);
  const videoInfoUrl = useRuforgeStore((s) => s.videoInfoUrl);
  const pumpDownloadQueue = useRuforgeStore((s) => s.pumpDownloadQueue);
  const releaseHeldDownloadJobs = useRuforgeStore((s) => s.releaseHeldDownloadJobs);

  useEffect(() => {
    const pending = pendingDownloadUrlRef.current;
    if (!downloadStartPending || !pending) return;
    if (url.trim() && !youtubeUrlsMatch(url, pending)) {
      clearDownloadStartPending();
    }
  }, [url, downloadStartPending, clearDownloadStartPending, pendingDownloadUrlRef]);

  useEffect(() => {
    if (!downloadStartPending) return;
    const pending = pendingDownloadUrlRef.current;
    if (!pending) {
      clearDownloadStartPending();
      return;
    }
    if (url.trim() && !youtubeUrlsMatch(url, pending)) return;

    const existing = downloadJobs.find(
      (j) =>
        youtubeUrlsMatch(j.url, pending) &&
        (j.status === "queued" || j.status === "paused" || j.status === "downloading"),
    );
    if (existing?.status === "downloading") {
      clearDownloadStartPending();
      return;
    }
    if (existing?.storageBlock && existing.status === "queued") {
      // Stays queued with the storage warning; the pump starts it once space frees up.
      if (existing.approval === "held") releaseHeldDownloadJobs();
      clearDownloadStartPending();
      return;
    }
    if (existing && existing.approval === "held") {
      releaseHeldDownloadJobs();
      pumpDownloadQueue();
      return;
    }
    if (existing && (existing.approval === "auto" || existing.status === "paused")) {
      // Click already armed this URL; keep Starting… until promote.
      return;
    }

    // A playlist still being listed waits, so the full list is what gets queued.
    if (metadataLoading || playlistListing) return;

    const st = useRuforgeStore.getState();
    const heroInfoUrl = st.videoInfoUrl;
    const heroReady =
      Boolean(st.videoInfo) &&
      Boolean(heroInfoUrl) &&
      heroInfoUrl != null &&
      youtubeUrlsMatch(heroInfoUrl, pending);

    if (heroReady) {
      if (downloadStartInflightRef.current) return;
      void executeDownloadStart();
      return;
    }

    // Inspect finished without hero info (error or empty). Start thin; job hydrate fills the rest.
    if (downloadStartInflightRef.current) return;
    clearDownloadStartPending();
    void startDownloadForUrl(pending);
  }, [
    downloadStartPending,
    metadataLoading,
    playlistListing,
    videoInfo,
    videoInfoUrl,
    url,
    downloadJobs,
    clearDownloadStartPending,
    executeDownloadStart,
    startDownloadForUrl,
    pumpDownloadQueue,
    releaseHeldDownloadJobs,
    pendingDownloadUrlRef,
    downloadStartInflightRef,
  ]);

  useEffect(() => {
    const { setDownloaderStartArmed } = useRuforgeStore.getState();
    setDownloaderStartArmed(downloadStartPending);
    return () => setDownloaderStartArmed(false);
  }, [downloadStartPending]);
}
