import { useCallback, useEffect, useMemo } from "react";
import type { DownloadJob } from "@/downloadQueue";
import { findLibraryDuplicate } from "@/duplicateDownload";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  enqueueExplorerWatch,
  openInDownloader,
  pickActiveExplorerJob,
  readLiveExplorerUrl,
  refuseFullStorageDownload,
} from "./explorerDownload";
import { explorerDownloadTargets } from "./explorerPageLabel";

export type ExplorerVideoStatus =
  | { kind: "idle" }
  | { kind: "queued" }
  | { kind: "downloading"; percent: number }
  | { kind: "paused"; jobId: string }
  | { kind: "library"; file: MediaFile };

/** A held job reads as queued: enqueueing again would not release it, so the button opens the Downloader. */
function videoStatus(job: DownloadJob | undefined, libraryFile: MediaFile | undefined): ExplorerVideoStatus {
  if (job?.status === "downloading") {
    return { kind: "downloading", percent: Math.round(job.progress?.percentage ?? 0) };
  }
  if (job?.status === "paused") return { kind: "paused", jobId: job.id };
  if (job) return { kind: "queued" };
  if (libraryFile) return { kind: "library", file: libraryFile };
  return { kind: "idle" };
}

/** Download state and actions for the page the Explorer shows, all through the downloader's own queue. */
export function useExplorerPageDownload(url: string, storageBlocksNewDownloads: boolean) {
  const { video, playlist } = useMemo(() => explorerDownloadTargets(url), [url]);
  const job = useRuforgeStore((s) => (video ? pickActiveExplorerJob(s.downloadJobs, video) : undefined));
  const entries = useRuforgeStore((s) => s.entries);
  // Scans the library, so it runs when the page or the library changes, not on every store tick.
  const libraryFile = useMemo(() => (video ? findLibraryDuplicate(video, entries)?.file : undefined), [video, entries]);
  const ensureLibraryEntriesLoaded = useRuforgeStore((s) => s.ensureLibraryEntriesLoaded);

  useEffect(() => {
    if (video) void ensureLibraryEntriesLoaded();
  }, [video, ensureLibraryEntriesLoaded]);

  const status = useMemo(() => videoStatus(job, libraryFile), [job, libraryFile]);

  const actOnVideo = useCallback(async () => {
    // The webview can have navigated before the url prop caught up, so judge the live video, not the shown one.
    const live = explorerDownloadTargets(await readLiveExplorerUrl()).video ?? video;
    const st = useRuforgeStore.getState();
    const now =
      live && live !== video
        ? videoStatus(pickActiveExplorerJob(st.downloadJobs, live), findLibraryDuplicate(live, st.entries)?.file)
        : status;
    if (now.kind === "library") return st.handlePlayFile(now.file);
    if (now.kind === "paused") return st.resumeDownloadJob(now.jobId);
    if (now.kind !== "idle") return st.setActiveTab("downloader");
    if (!live) return;
    if (storageBlocksNewDownloads) return refuseFullStorageDownload(live);
    enqueueExplorerWatch(live, true);
  }, [status, storageBlocksNewDownloads, video]);

  const openPlaylist = useCallback(() => {
    if (playlist) openInDownloader(playlist);
  }, [playlist]);

  return { video, playlist, status, actOnVideo, openPlaylist };
}
