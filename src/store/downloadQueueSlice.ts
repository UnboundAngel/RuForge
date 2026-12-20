import { invoke } from "@tauri-apps/api/core";
import type { StateCreator } from "zustand";
import { mapEnqueueSourceToEntryPoint, recordActivity } from "../lib/activityLog";
import { markMusicDownloadManualCancel } from "../lib/musicDownloadManualCancel";
import {
  mergeDownloadProgressWithSmoothing,
  resetDownloadProgressEtaSmoothing,
  trackDownloadPeakBps,
} from "../downloadProgress";
import {
  cookieContextFromSettings,
  downloadJobMediaNeedsHydration,
  patchDownloadJobOptionsForAudio,
  patchDownloadJobOptionsFromSettings,
  videoInfoToDownloadJobSnapshot,
  type DownloadJob,
  type DownloadJobFinishedPayload,
  type DownloadJobOptions,
  DEFAULT_MAX_CONCURRENT_DOWNLOADS,
  jobHasDownloadTransferStarted,
  isSettledDownloadStatus,
} from "../downloadQueue";
import { persistDownloadJobs } from "../downloadQueuePersist";
import { restoreDownloadQueueFromSessionIfEmpty } from "../downloadQueueRestore";
import type { ProgressPayload } from "../types";
import {
  commitLastDownloadBatchFromJobs,
  devBatchToolsEnabled,
} from "../lib/devLastDownloadBatch";
import type { RuforgeStore } from "./ruforgeStoreTypes";
import { snapshotWithResolvedFileSize } from "../downloadJobFileSizes";
import {
  disarmDownloadJobWatchdog,
  initDownloadJobWatchdog,
  touchDownloadJobWatchdog,
  progressAdvancesDownloadWatchdog,
} from "../downloadJobWatchdog";
import { updatePlaylistDownloadSidecarFromJob } from "../lib/playlistDownloadSidecar";
import {
  clearSkippedJobRemovalTimer,
  clearTimedOutJobRemovalTimer,
  ensureLibraryEntriesLoaded,
  killDownloadJobIfStillActive,
  markJobSkippedLibraryDuplicate,
  scheduleSkippedJobRemoval,
} from "./downloadQueue/duplicateSkip";
import { enqueueDownloadJob, type EnqueueDownloadMeta } from "./downloadQueue/enqueue";
import { handleStalledDownloadJob, handleTimedOutDownloadJob } from "./downloadQueue/failureHandling";
import { handleDownloadJobFinished } from "./downloadQueue/finish";
import {
  heroClearWhenUrlNotInQueue,
  resolveFocusAfterMutation,
  syncLegacyDownloaderUi,
} from "./downloadQueue/heroSync";
import { hydrateDownloadJobMetadata } from "./downloadQueue/hydrate";
import {
  promoteEligibleJobs,
  resumePausedDownloadJob,
  startHydratedDownloadJob,
} from "./downloadQueue/startJob";
import {
  announceStorageBlocks,
  refreshDiskProbes,
  syncStorageFlags,
} from "./downloadQueue/storageGate";

export type DownloadQueueSlice = {
  downloadJobs: DownloadJob[];
  focusedJobId: string | null;
  maxConcurrentDownloads: number;
  activeDownloadJobId: string | null;

  setDownloaderFocusedJobId: (id: string | null) => void;
  confirmPendingDownloadJob: (jobId: string, approve: boolean) => void;
  /** Pre-download rows (`held`) become pump-eligible (`auto`) when the user clicks Download. */
  releaseHeldDownloadJobs: () => void;
  /** After reload, re-fetch `get_video_info` for queued/paused rows with thin metadata. */
  queueHydrateOrphanMetadata: () => void;
  /** When in-memory queue is empty but sessionStorage still has rows, restore into the store. */
  restoreDownloadQueueFromSessionIfEmpty: () => void;

  enqueueDownload: (
    url: string,
    options: DownloadJobOptions,
    meta?: EnqueueDownloadMeta,
  ) => string;
  pauseDownloadJob: (id: string) => Promise<void>;
  resumeDownloadJob: (id: string) => Promise<void>;
  retryDownloadJob: (id: string) => void;
  removeDownloadJob: (id: string, opts?: { manual?: boolean }) => Promise<void>;
  /** Auto-skip duplicates: show `skipped` row briefly, then remove. */
  skipDownloadJobAsLibraryDuplicate: (id: string) => void;
  reorderDownloadJobs: (fromIndex: number, toIndex: number) => void;
  setDownloadJobAudioOnly: (jobId: string, audioOnly: boolean) => void;
  /** Queued/paused rows pick up subtitle + scrubber prefs from Settings. */
  syncQueuedJobMediaOptionsFromSettings: () => void;
  applyDownloadProgress: (payload: ProgressPayload) => void;
  onDownloadJobFinished: (payload: DownloadJobFinishedPayload) => void;
  onDownloadJobPaused: (jobId: string) => void;
  pumpDownloadQueue: () => void;
  /** Load gallery rows when empty so URL paste can soft-warn duplicates. */
  ensureLibraryEntriesLoaded: () => Promise<void>;
};

export const createDownloadQueueSlice: StateCreator<
  RuforgeStore,
  [],
  [],
  DownloadQueueSlice
> = (set, get) => {
  initDownloadJobWatchdog(get, handleStalledDownloadJob(get), handleTimedOutDownloadJob(get));

  return {
    downloadJobs: [],
    focusedJobId: null,
    maxConcurrentDownloads: DEFAULT_MAX_CONCURRENT_DOWNLOADS,
    activeDownloadJobId: null,

    setDownloaderFocusedJobId: (id) => {
      set((s) => ({
        focusedJobId: id,
        ...syncLegacyDownloaderUi(s.downloadJobs, id),
      }));
      if (!id) return;
      const job = get().downloadJobs.find((j) => j.id === id);
      if (job && downloadJobMediaNeedsHydration(job.metadata)) {
        void hydrateDownloadJobMetadata(get, set, job.id, job.url);
      }
    },

    queueHydrateOrphanMetadata: () => {
      get().restoreDownloadQueueFromSessionIfEmpty();
      for (const j of get().downloadJobs) {
        if (
          (j.status === "queued" || j.status === "paused") &&
          downloadJobMediaNeedsHydration(j.metadata)
        ) {
          void hydrateDownloadJobMetadata(get, set, j.id, j.url, { failJobOnError: true });
        }
      }
    },

    restoreDownloadQueueFromSessionIfEmpty: () => {
      const s = get();
      const patch = restoreDownloadQueueFromSessionIfEmpty(
        s.downloadJobs,
        s.focusedJobId,
      );
      if (!patch) return;
      set({
        downloadJobs: patch.downloadJobs,
        focusedJobId: patch.focusedJobId,
      });
    },

    confirmPendingDownloadJob: (jobId, approve) => {
      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) =>
          j.id === jobId && j.status === "queued" && j.approval === "pending"
            ? { ...j, approval: approve ? ("auto" as const) : ("manual" as const) }
            : j,
        );
        persistDownloadJobs(downloadJobs);
        return { downloadJobs };
      });
      if (approve) {
        get().pumpDownloadQueue();
      }
    },

    releaseHeldDownloadJobs: () => {
      const held = get()
        .downloadJobs.filter((j) => j.status === "queued" && j.approval === "held")
        .sort((a, b) => a.createdAt - b.createdAt);
      if (held.length > 0 && devBatchToolsEnabled()) {
        const st = get();
        commitLastDownloadBatchFromJobs(held, {
          heroUrl: st.url,
          heroVideoInfo:
            st.videoInfo != null
              ? videoInfoToDownloadJobSnapshot(st.videoInfo)
              : null,
        });
      }
      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) =>
          j.status === "queued" && j.approval === "held"
            ? { ...j, approval: "auto" as const }
            : j,
        );
        persistDownloadJobs(downloadJobs);
        return { downloadJobs };
      });
      // Held rows already wear the warning; say it out loud once the user asks them to start.
      announceStorageBlocks(get, held.filter((j) => j.storageBlock));
    },

    enqueueDownload: (url, options, meta) => enqueueDownloadJob(get, set, url, options, meta),

    skipDownloadJobAsLibraryDuplicate: (id) => {
      const job = get().downloadJobs.find((j) => j.id === id);
      if (!job || job.status === "skipped") return;
      const wasDownloading = job.status === "downloading";

      set((s) => {
        const downloadJobs = markJobSkippedLibraryDuplicate(s.downloadJobs, id);
        persistDownloadJobs(downloadJobs);
        const focus = resolveFocusAfterMutation(downloadJobs, s.focusedJobId);
        return {
          downloadJobs,
          focusedJobId: focus,
          ...syncLegacyDownloaderUi(downloadJobs, focus),
        };
      });
      disarmDownloadJobWatchdog(id);
      if (wasDownloading) {
        void killDownloadJobIfStillActive(id);
      }
      if (job.options.playlistOutputFolder?.trim()) {
        updatePlaylistDownloadSidecarFromJob(get().downloadJobs, job, "done");
      }
      scheduleSkippedJobRemoval(get, id);
    },

    pauseDownloadJob: async (id) => {
      const job = get().downloadJobs.find((j) => j.id === id);
      if (!job) return;
      disarmDownloadJobWatchdog(id);

      if (job.status === "downloading") {
        try {
          await invoke("pause_download_job", { jobId: id });
        } catch (e) {
          // Backend kill failed (process may already be gone). Still force UI
          // out of "downloading" so the job doesn't appear permanently stuck.
          console.error("[RuForge] pause_download_job failed — forcing paused state", e);
        }
        set((s) => {
          const downloadJobs = s.downloadJobs.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: "paused" as const,
                  approval: "manual" as const,
                  resumeOnStart: true,
                  progress: j.progress,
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
        get().pumpDownloadQueue();
        return;
      }

      if (job.status === "queued") {
        set((s) => {
          const downloadJobs = s.downloadJobs.map((j) =>
            j.id === id
              ? {
                  ...j,
                  status: "paused" as const,
                  approval: "manual" as const,
                  resumeOnStart: true,
                }
              : j,
          );
          persistDownloadJobs(downloadJobs);
          return { downloadJobs };
        });
      }
    },

    resumeDownloadJob: (id) => resumePausedDownloadJob(get, set, id),

    retryDownloadJob: (id) => {
      const job = get().downloadJobs.find((j) => j.id === id);
      if (!job || (job.status !== "failed" && job.status !== "timed_out")) return;
      clearTimedOutJobRemovalTimer(id);
      const resume = jobHasDownloadTransferStarted(job);
      set((s) => {
        // A retry after signing in or picking another browser must send the cookies picked now.
        const cookies = cookieContextFromSettings(s.settings);
        const downloadJobs = s.downloadJobs.map((j) =>
          j.id === id
            ? {
                ...j,
                options: { ...j.options, ...cookies },
                status: "queued" as const,
                approval: "auto" as const,
                error: null,
                progress: null,
                resumeOnStart: resume,
                createdAt: Date.now(),
              }
            : j,
        );
        persistDownloadJobs(downloadJobs);
        return { downloadJobs };
      });
      get().pumpDownloadQueue();
    },

    removeDownloadJob: async (id, opts) => {
      const job = get().downloadJobs.find((j) => j.id === id);
      if (!job) return;
      if (
        opts?.manual &&
        (job.status === "queued" || job.status === "downloading" || job.status === "paused")
      ) {
        recordActivity({
          kind: "download_canceled",
          entryPoint: mapEnqueueSourceToEntryPoint(job.enqueueSource),
        });
      }
      // Any removal of a live row is a cancel, never a finished download, so the rail chip does not celebrate it.
      if (job.status === "queued" || job.status === "downloading" || job.status === "paused") {
        markMusicDownloadManualCancel(job.url);
      }
      disarmDownloadJobWatchdog(id);
      clearSkippedJobRemovalTimer(id);
      clearTimedOutJobRemovalTimer(id);
      if (job.status === "downloading") {
        await get().pauseDownloadJob(id);
      }
      set((s) => {
        const downloadJobs = s.downloadJobs.filter((j) => j.id !== id);
        persistDownloadJobs(downloadJobs);
        const focus =
          s.focusedJobId === id
            ? resolveFocusAfterMutation(downloadJobs, null)
            : resolveFocusAfterMutation(downloadJobs, s.focusedJobId);
        return {
          downloadJobs,
          focusedJobId: focus,
          ...syncLegacyDownloaderUi(downloadJobs, focus),
          ...heroClearWhenUrlNotInQueue(s, downloadJobs),
        };
      });
      // Manual queue removal (explorer toggle, dismiss row, etc.) must not drop
      // localStorage metadata; hero paste and re-add reuse it. Idle eviction after
      // download finish + LRU cap handle cleanup instead.
      get().pumpDownloadQueue();
    },

    reorderDownloadJobs: (fromIndex, toIndex) => {
      set((s) => {
        const jobs = [...s.downloadJobs];
        const movable = (j: DownloadJob) =>
          j.status === "queued" || j.status === "paused";
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= jobs.length ||
          toIndex >= jobs.length ||
          !movable(jobs[fromIndex]!)
        ) {
          return s;
        }
        const [item] = jobs.splice(fromIndex, 1);
        jobs.splice(toIndex, 0, item!);
        persistDownloadJobs(jobs);
        return { downloadJobs: jobs };
      });
      get().pumpDownloadQueue();
    },

    setDownloadJobAudioOnly: (jobId, audioOnly) => {
      const settings = get().settings;
      let changed = false;
      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) => {
          if (j.id !== jobId) return j;
          if (j.status !== "queued" && j.status !== "paused") return j;
          if (j.options.audioOnly === audioOnly) return j;
          changed = true;
          const metadata = j.metadata
            ? snapshotWithResolvedFileSize(j.metadata, audioOnly)
            : j.metadata;
          return {
            ...j,
            options: patchDownloadJobOptionsForAudio(j.options, audioOnly, settings),
            metadata,
          };
        });
        if (!changed) return s;
        persistDownloadJobs(downloadJobs);
        return { downloadJobs };
      });
      if (!changed) return;
      // Audio-only is far smaller, so flipping it can lift or add a storage block.
      syncStorageFlags(get, set);
      if (settings.rememberAudioOnlyDefault && settings.downloadAudioOnly !== audioOnly) {
        void get().updateSetting("downloadAudioOnly", audioOnly);
      }
    },

    syncQueuedJobMediaOptionsFromSettings: () => {
      const settings = get().settings;
      let changed = false;
      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) => {
          if (j.status !== "queued" && j.status !== "paused") return j;
          const options = patchDownloadJobOptionsFromSettings(j.options, settings);
          if (options === j.options) return j;
          changed = true;
          return { ...j, options };
        });
        if (!changed) return s;
        persistDownloadJobs(downloadJobs);
        return { downloadJobs };
      });
    },

    applyDownloadProgress: (payload) => {
      const prevJob = get().downloadJobs.find((j) => j.id === payload.jobId);
      const prevProgress = prevJob?.progress ?? null;
      const advancesWatchdog = progressAdvancesDownloadWatchdog(prevProgress, payload);

      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) => {
          if (j.id !== payload.jobId || isSettledDownloadStatus(j.status) || j.status === "paused") {
            return j;
          }
          const progress = mergeDownloadProgressWithSmoothing(
            j.id,
            j.progress,
            payload,
          );
          const peak = trackDownloadPeakBps(
            { downloadingSince: j.downloadingSince, peakBps: j.peakBps, speedSamples: j.speedSamples },
            progress.speed,
          );
          return { ...j, progress, ...peak };
        });
        let focus = s.focusedJobId;
        const payloadJob = downloadJobs.find((j) => j.id === payload.jobId);
        const focusedJob = focus ? downloadJobs.find((j) => j.id === focus) : null;
        if (payloadJob?.status === "downloading" && focusedJob?.status !== "downloading") {
          focus = payload.jobId;
        }
        return {
          downloadJobs,
          focusedJobId: focus,
          ...syncLegacyDownloaderUi(downloadJobs, focus),
        };
      });
      const job = get().downloadJobs.find((j) => j.id === payload.jobId);
      if (job?.status === "downloading" && advancesWatchdog) {
        touchDownloadJobWatchdog(payload.jobId);
      }
    },

    onDownloadJobPaused: (jobId) => {
      disarmDownloadJobWatchdog(jobId);
      resetDownloadProgressEtaSmoothing(jobId);
      set((s) => {
        const downloadJobs = s.downloadJobs.map((j) =>
          j.id === jobId && j.status === "downloading"
            ? {
                ...j,
                status: "paused" as const,
                approval: "manual" as const,
                resumeOnStart: true,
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
      get().pumpDownloadQueue();
    },

    onDownloadJobFinished: (payload) => handleDownloadJobFinished(get, set, payload),

    pumpDownloadQueue: () => {
      void (async () => {
        // Promote immediately so the hero flips to downloading. Duplicate skip
        // still awaits a cold gallery scan inside startHydratedDownloadJob /
        // trySkipLibraryDuplicateJob — after the user already sees progress UI.
        const starts: { id: string; url: string; resume: boolean }[] = [];
        const skippedIds: string[] = [];
        const storageBlocked: DownloadJob[] = [];
        const probeRefresh = refreshDiskProbes(get);

        set((s) => {
          const {
            jobs: downloadJobs,
            starts: batchStarts,
            skippedIds: batchSkipped,
            newlyBlocked,
          } = promoteEligibleJobs(s.downloadJobs, s.maxConcurrentDownloads, get);
          starts.push(...batchStarts);
          skippedIds.push(...batchSkipped);
          storageBlocked.push(...newlyBlocked);

          if (batchStarts.length === 0 && batchSkipped.length === 0) {
            const focus = resolveFocusAfterMutation(downloadJobs, s.focusedJobId);
            return {
              downloadJobs,
              focusedJobId: focus,
              ...syncLegacyDownloaderUi(downloadJobs, focus),
            };
          }

          persistDownloadJobs(downloadJobs);
          const focus = resolveFocusAfterMutation(downloadJobs, s.focusedJobId);
          return {
            downloadJobs,
            focusedJobId: focus,
            ...syncLegacyDownloaderUi(downloadJobs, focus),
          };
        });

        for (const id of skippedIds) {
          scheduleSkippedJobRemoval(get, id);
        }
        const startDelayMs = get().settings.downloadJobStartDelayMs ?? 0;
        for (let i = 0; i < starts.length; i++) {
          if (i > 0 && startDelayMs > 0) {
            await new Promise<void>((r) => setTimeout(r, startDelayMs));
          }
          startHydratedDownloadJob(get, set, starts[i].id, starts[i].url, starts[i].resume);
        }
        announceStorageBlocks(get, storageBlocked);
        if (await probeRefresh) get().pumpDownloadQueue();
      })();
    },

    ensureLibraryEntriesLoaded: () => ensureLibraryEntriesLoaded(get),
  };
};
