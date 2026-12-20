import { invoke } from "@tauri-apps/api/core";
import type { StoreApi } from "zustand";
import {
  DOWNLOAD_TIMED_OUT_MESSAGE,
  toInvokeDownloadOptions,
  type DownloadJob,
} from "../../downloadQueue";
import { collapseDownloadJobsByUrl, persistDownloadJobs } from "../../downloadQueuePersist";
import { runDevSimulatedDownload } from "../../lib/devSimulateDownloadTimeline";
import {
  armDownloadJobWatchdog,
  disarmDownloadJobWatchdog,
  touchDownloadJobWatchdog,
} from "../../downloadJobWatchdog";
import { applyStorageFit } from "../../storageFit";
import { youtubeUrlsMatch } from "../../youtubeUrl";
import type { RuforgeStore } from "../ruforgeStoreTypes";
import { resolveFocusAfterMutation, syncLegacyDownloaderUi } from "./heroSync";
import {
  isDownloadStartTimeoutError,
  isYtDlpStartCancelledError,
  killDownloadJobIfStillActive,
  markJobSkippedLibraryDuplicate,
  scheduleTimedOutJobRemoval,
  shouldAutoSkipLibraryDuplicate,
  trySkipLibraryDuplicateJob,
} from "./duplicateSkip";
import { hydrateDownloadJobMetadata } from "./hydrate";
import { storageFitContext } from "./storageGate";

export function startHydratedDownloadJob(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
  jobId: string,
  url: string,
  resume: boolean,
): void {
  void (async () => {
    armDownloadJobWatchdog(jobId);
    try {
      if (await trySkipLibraryDuplicateJob(get, jobId, url)) {
        disarmDownloadJobWatchdog(jobId);
        get().pumpDownloadQueue();
        return;
      }
      await hydrateDownloadJobMetadata(get, set, jobId, url);
      const job = get().downloadJobs.find((j) => j.id === jobId);
      if (!job || job.status !== "downloading") {
        disarmDownloadJobWatchdog(jobId);
        return;
      }
      touchDownloadJobWatchdog(jobId);
      if (await trySkipLibraryDuplicateJob(get, jobId, url)) {
        disarmDownloadJobWatchdog(jobId);
        get().pumpDownloadQueue();
        return;
      }
      if (
        job.devSimulateDownload &&
        import.meta.env.DEV &&
        get().settings.showDebuggingSettings === true
      ) {
        await runDevSimulatedDownload(get, jobId, url);
        return;
      }
      const still = get().downloadJobs.find((j) => j.id === jobId);
      if (!still || still.status !== "downloading") {
        disarmDownloadJobWatchdog(jobId);
        return;
      }
      const invokeOptions = toInvokeDownloadOptions(still.options);
      await invoke("start_download_job", {
        jobId,
        url,
        options: invokeOptions,
        resume,
      });
      const afterStart = get().downloadJobs.find((j) => j.id === jobId);
      if (!afterStart || afterStart.status !== "downloading") {
        await killDownloadJobIfStillActive(jobId);
        disarmDownloadJobWatchdog(jobId);
        return;
      }
      touchDownloadJobWatchdog(jobId);
    } catch (e) {
      const latest = get().downloadJobs.find((j) => j.id === jobId);
      if (!latest || latest.status !== "downloading") {
        await killDownloadJobIfStillActive(jobId);
        disarmDownloadJobWatchdog(jobId);
        return;
      }
      const msg = String(e);
      if (isYtDlpStartCancelledError(msg)) {
        if (await trySkipLibraryDuplicateJob(get, jobId, url)) {
          disarmDownloadJobWatchdog(jobId);
          get().pumpDownloadQueue();
          return;
        }
      }
      const timedOut = isDownloadStartTimeoutError(msg);
      const approval = latest.approval;
      get().onDownloadJobFinished({
        jobId,
        url,
        success: false,
        timedOut,
        error: timedOut ? DOWNLOAD_TIMED_OUT_MESSAGE : msg,
      });
      if (!timedOut && approval === "auto") {
        scheduleTimedOutJobRemoval(get, jobId);
      }
    }
  })();
}

export async function resumePausedDownloadJob(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
  id: string,
): Promise<void> {
  const job = get().downloadJobs.find((j) => j.id === id);
  if (!job || job.status !== "paused") return;

  if (await trySkipLibraryDuplicateJob(get, id, job.url)) {
    get().pumpDownloadQueue();
    return;
  }

  const running = get().downloadJobs.filter((j) => j.status === "downloading").length;
  const atCapacity = running >= get().maxConcurrentDownloads;

  const resumeNow = Date.now();
  set((s) => {
    const downloadJobs = s.downloadJobs.map((j) =>
      j.id === id
        ? {
            ...j,
            status: (atCapacity ? "queued" : "downloading") as DownloadJob["status"],
            approval: "auto" as const,
            error: null,
            resumeOnStart: true,
            downloadingSince: atCapacity ? j.downloadingSince : resumeNow,
          }
        : j,
    );
    persistDownloadJobs(downloadJobs);
    const focus = resolveFocusAfterMutation(downloadJobs, s.focusedJobId);
    return {
      downloadJobs,
      focusedJobId: focus,
      ...syncLegacyDownloaderUi(downloadJobs, focus),
    };
  });

  if (atCapacity) {
    get().pumpDownloadQueue();
    return;
  }

  armDownloadJobWatchdog(id);
  try {
    if (await trySkipLibraryDuplicateJob(get, id, job.url)) {
      disarmDownloadJobWatchdog(id);
      get().pumpDownloadQueue();
      return;
    }
    await hydrateDownloadJobMetadata(get, set, id, job.url);
    const latest = get().downloadJobs.find((j) => j.id === id);
    if (!latest || latest.status !== "downloading") {
      disarmDownloadJobWatchdog(id);
      return;
    }
    touchDownloadJobWatchdog(id);
    if (await trySkipLibraryDuplicateJob(get, id, job.url)) {
      disarmDownloadJobWatchdog(id);
      get().pumpDownloadQueue();
      return;
    }
    const still = get().downloadJobs.find((j) => j.id === id);
    if (!still || still.status !== "downloading") {
      disarmDownloadJobWatchdog(id);
      return;
    }
    await invoke("start_download_job", {
      jobId: id,
      url: job.url,
      options: toInvokeDownloadOptions(still.options),
      resume: true,
    });
    const afterStart = get().downloadJobs.find((j) => j.id === id);
    if (!afterStart || afterStart.status !== "downloading") {
      await killDownloadJobIfStillActive(id);
      disarmDownloadJobWatchdog(id);
      return;
    }
    touchDownloadJobWatchdog(id);
  } catch (e) {
    const current = get().downloadJobs.find((j) => j.id === id);
    if (!current || current.status !== "downloading") {
      await killDownloadJobIfStillActive(id);
      disarmDownloadJobWatchdog(id);
      return;
    }
    const msg = String(e);
    if (isYtDlpStartCancelledError(msg)) {
      if (await trySkipLibraryDuplicateJob(get, id, job.url)) {
        disarmDownloadJobWatchdog(id);
        get().pumpDownloadQueue();
        return;
      }
    }
    const timedOut = isDownloadStartTimeoutError(msg);
    const approval = current.approval;
    get().onDownloadJobFinished({
      jobId: id,
      url: job.url,
      success: false,
      timedOut,
      error: timedOut ? DOWNLOAD_TIMED_OUT_MESSAGE : msg,
    });
    if (!timedOut && approval === "auto") {
      scheduleTimedOutJobRemoval(get, id);
    }
  }
}

/** Promote queued+auto jobs until at capacity; returns jobs to start (hydrate+invoke). */
export function promoteEligibleJobs(
  downloadJobs: DownloadJob[],
  max: number,
  getStore: () => RuforgeStore,
): {
  jobs: DownloadJob[];
  starts: { id: string; url: string; resume: boolean }[];
  skippedIds: string[];
  newlyBlocked: DownloadJob[];
} {
  const fit = applyStorageFit(collapseDownloadJobsByUrl(downloadJobs), storageFitContext(getStore));
  let jobs = fit.jobs;
  const starts: { id: string; url: string; resume: boolean }[] = [];
  const skippedIds: string[] = [];
  let running = jobs.filter((j) => j.status === "downloading").length;

  while (running < max) {
    const next = jobs.find(
      (j) =>
        j.status === "queued" &&
        j.approval === "auto" &&
        !j.storageBlock &&
        !jobs.some(
          (other) =>
            other.status === "downloading" &&
            youtubeUrlsMatch(other.url, j.url),
        ),
    );
    if (!next) break;

    if (shouldAutoSkipLibraryDuplicate(getStore, next.url)) {
      jobs = markJobSkippedLibraryDuplicate(jobs, next.id);
      skippedIds.push(next.id);
      continue;
    }

    const resume = Boolean(next.resumeOnStart);
    starts.push({
      id: next.id,
      url: next.url,
      resume,
    });
    const now = Date.now();
    const priorBytes =
      typeof next.progress?.downloadedBytes === "number" && next.progress.downloadedBytes > 0
        ? next.progress.downloadedBytes
        : typeof next.resumedBytes === "number" && next.resumedBytes > 0
          ? next.resumedBytes
          : 0;
    jobs = jobs.map((j) =>
      j.id === next.id
        ? {
            ...j,
            status: "downloading" as const,
            error: null,
            resumeOnStart: false,
            downloadingSince: now,
            resumedBytes: resume ? priorBytes : 0,
            peakBps: undefined,
            speedSamples: undefined,
          }
        : j,
    );
    running++;
  }
  return { jobs, starts, skippedIds, newlyBlocked: fit.newlyBlocked };
}
