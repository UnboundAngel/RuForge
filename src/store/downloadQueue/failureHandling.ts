import { invoke } from "@tauri-apps/api/core";
import type { StoreApi } from "zustand";
import { shouldAutoRetryFailure } from "../../lib/downloadFailureReason";
import { DOWNLOAD_TIMED_OUT_MESSAGE, type DownloadJob } from "../../downloadQueue";
import { persistDownloadJobs } from "../../downloadQueuePersist";
import type { RuforgeStore } from "../ruforgeStoreTypes";

const DOWNLOAD_STALL_ERROR =
  "Download stalled (no progress from yt-dlp). Check your connection, then Retry or Resume.";

export function handleStalledDownloadJob(get: () => RuforgeStore): (jobId: string) => void {
  return (jobId) => {
    void (async () => {
      const job = get().downloadJobs.find((j) => j.id === jobId);
      if (!job || job.status !== "downloading") return;

      try {
        await invoke("pause_download_job", { jobId });
      } catch (e) {
        console.warn("[RuForge] stall cleanup pause_download_job:", e);
      }

      const latest = get().downloadJobs.find((j) => j.id === jobId);
      if (!latest || latest.status !== "downloading") return;

      get().onDownloadJobFinished({
        jobId,
        url: job.url,
        success: false,
        error: DOWNLOAD_STALL_ERROR,
      });
    })();
  };
}

export function handleTimedOutDownloadJob(get: () => RuforgeStore): (jobId: string) => void {
  return (jobId) => {
    void (async () => {
      const job = get().downloadJobs.find((j) => j.id === jobId);
      if (!job || job.status !== "downloading") return;

      try {
        await invoke("pause_download_job", { jobId });
      } catch (e) {
        console.warn("[RuForge] timeout cleanup pause_download_job:", e);
      }

      get().onDownloadJobFinished({
        jobId,
        url: job.url,
        success: false,
        timedOut: true,
        error: DOWNLOAD_TIMED_OUT_MESSAGE,
      });
    })();
  };
}

/**
 * Maximum total attempts per batch item (original + auto-retries).
 * One repeatedly-failing track cannot exhaust retries for others because the counter is per-job.
 */
const BATCH_MAX_ATTEMPTS = 3;

/**
 * Re-queues retriable failed or timed-out items of an idle playlistOutputFolder batch (no
 * queued/downloading/paused jobs). Failures a retry right away cannot fix (private, sign-in, rate
 * limit, missing format) are never retried.
 */
export function sweepBatchRetries(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
): void {
  const jobs = get().downloadJobs;

  const byFolder = new Map<string, DownloadJob[]>();
  for (const job of jobs) {
    const folder = job.options.playlistOutputFolder;
    if (!folder) continue;
    const group = byFolder.get(folder);
    if (group) group.push(job);
    else byFolder.set(folder, [job]);
  }

  const retryIds: string[] = [];
  for (const groupJobs of byFolder.values()) {
    const hasActive = groupJobs.some(
      (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
    );
    if (hasActive) continue;

    for (const j of groupJobs) {
      if ((j.status === "failed" || j.status === "timed_out") && (j.attemptCount ?? 1) < BATCH_MAX_ATTEMPTS && shouldAutoRetryFailure(j.status, j.error)) {
        retryIds.push(j.id);
      }
    }
  }

  if (retryIds.length === 0) return;

  const now = Date.now();
  set((s) => {
    const downloadJobs = s.downloadJobs.map((j) => {
      if (!retryIds.includes(j.id)) return j;
      return {
        ...j,
        status: "queued" as const,
        approval: "auto" as const,
        error: null,
        progress: null,
        resumeOnStart: false,
        createdAt: now,
        attemptCount: (j.attemptCount ?? 1) + 1,
      };
    });
    persistDownloadJobs(downloadJobs);
    return { downloadJobs };
  });

  get().pumpDownloadQueue();
}
