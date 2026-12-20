import type { StoreApi } from "zustand";
import {
  classifyDownloadError,
  mapEnqueueSourceToEntryPoint,
  recordActivity,
} from "../../lib/activityLog";
import { plainDownloadFailureMessage } from "../../lib/downloadFailureReason";
import { qualityLabelFromHeight, resetDownloadProgressEtaSmoothing } from "../../downloadProgress";
import {
  downloadJobDestinationKey,
  DOWNLOAD_TIMED_OUT_MESSAGE,
  type DownloadJob,
  type DownloadJobFinishedPayload,
  isSettledDownloadStatus,
} from "../../downloadQueue";
import { persistDownloadJobs } from "../../downloadQueuePersist";
import { stripFailurePrefix } from "../../lib/toolsInstallFlow";
import {
  appendOutputPathToLastBatch,
  appendReplayOutputPath,
  isDevReplayOutputCaptureActive,
} from "../../lib/devLastDownloadBatch";
import { evictDownloadJobMetadataCacheWhenIdle } from "../../downloadQueueMetadataCache";
import { disarmDownloadJobWatchdog } from "../../downloadJobWatchdog";
import { deliverUserNotification } from "../../systemNotify";
import { noteIslandDownloadDone } from "../../lib/islandDownloadDone";
import {
  finishedJobNotificationInfo,
  recordDownloadNotification,
} from "../../notifications/sources/downloadItems";
import { updatePlaylistDownloadSidecarFromJob } from "../../lib/playlistDownloadSidecar";
import { mediaFileFromDownloadFinish } from "../../galleryEntries";
import { isAudioOnlyPath } from "../../mediaKind";
import { announceLibraryArrival } from "../../components/library/libraryArrivals";
import { announcePlaylistArrival, jobDisplayTitle, jobThumbnailUrl } from "../../lib/playlistFlyTargets";
import { tagFreshDownload, tagVideo } from "../../lib/libraryTagsStore";
import { gameTagId } from "../../lib/libraryTags";
import { takePendingGameTag } from "@games";
import { extractYouTubeVideoId, youtubeUrlsMatch } from "../../youtubeUrl";
import type { RuforgeStore } from "../ruforgeStoreTypes";
import { scheduleSkippedJobRemoval, scheduleTimedOutJobRemoval } from "./duplicateSkip";
import { sweepBatchRetries } from "./failureHandling";
import { notifyDownloadFailed } from "./failureNotice";
import {
  heroClearPatchForUrl,
  heroClearWhenUrlNotInQueue,
  resolveFocusAfterMutation,
  syncLegacyDownloaderUi,
} from "./heroSync";
import { promoteEligibleJobs, startHydratedDownloadJob } from "./startJob";
import { announceStorageBlocks } from "./storageGate";

export function handleDownloadJobFinished(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
  payload: DownloadJobFinishedPayload,
): void {
  disarmDownloadJobWatchdog(payload.jobId);
  resetDownloadProgressEtaSmoothing(payload.jobId);
  const finishedJobBefore = get().downloadJobs.find((j) => j.id === payload.jobId);
  if (!finishedJobBefore || isSettledDownloadStatus(finishedJobBefore.status)) {
    return;
  }
  if (payload.success) noteIslandDownloadDone(finishedJobBefore);
  if (payload.success && payload.outputPath && payload.url?.trim()) {
    if (isDevReplayOutputCaptureActive()) {
      appendReplayOutputPath(payload.url, payload.outputPath);
    }
    appendOutputPathToLastBatch(payload.url, payload.outputPath);
  }
  const starts: { id: string; url: string; resume: boolean }[] = [];
  const skippedIds: string[] = [];
  const storageBlocked: DownloadJob[] = [];
  let finishedUrl: string | undefined;
  const heroUrlBeforeFinish = get().url.trim();
  let playlistSidecarJob: DownloadJob | undefined;
  let playlistSidecarStatus: "done" | "failed" | undefined;

  set((s) => {
    const finishedJob = s.downloadJobs.find((j) => j.id === payload.jobId);
    if (finishedJob && isSettledDownloadStatus(finishedJob.status)) {
      return {};
    }
    finishedUrl =
      payload.url?.trim() || finishedJob?.url?.trim() || undefined;

    if (finishedJob?.options.playlistOutputFolder?.trim()) {
      playlistSidecarJob = finishedJob;
      playlistSidecarStatus = payload.success ? "done" : "failed";
    }

    let downloadJobs = s.downloadJobs.map((j) =>
      j.id === payload.jobId
        ? {
            ...j,
            status: payload.success
              ? ("completed" as const)
              : payload.timedOut
                ? ("timed_out" as const)
                : ("failed" as const),
            error: payload.timedOut ? (payload.error ?? null) : plainDownloadFailureMessage(payload.error),
            resumeOnStart: false,
          }
        : j,
    );

    if (payload.success) {
      const finishedDestination = finishedJob ? downloadJobDestinationKey(finishedJob.options) : "";
      downloadJobs = downloadJobs.filter(
        (j) =>
          j.id !== payload.jobId &&
          !(
            finishedUrl &&
            youtubeUrlsMatch(j.url, finishedUrl) &&
            downloadJobDestinationKey(j.options) === finishedDestination
          ),
      );
    }

    persistDownloadJobs(downloadJobs);

    const {
      jobs: promotedJobs,
      starts: batchStarts,
      skippedIds: batchSkipped,
      newlyBlocked,
    } = promoteEligibleJobs(downloadJobs, s.maxConcurrentDownloads, get);
    downloadJobs = promotedJobs;
    starts.push(...batchStarts);
    skippedIds.push(...batchSkipped);
    storageBlocked.push(...newlyBlocked);
    persistDownloadJobs(downloadJobs);

    const focus = resolveFocusAfterMutation(downloadJobs, s.focusedJobId);

    return {
      downloadJobs,
      focusedJobId: focus,
      ...syncLegacyDownloaderUi(downloadJobs, focus),
      ...(payload.success
        ? {
            ...heroClearPatchForUrl(s, finishedUrl),
            ...heroClearWhenUrlNotInQueue(s, downloadJobs),
          }
        : {}),
    };
  });

  for (const id of skippedIds) {
    scheduleSkippedJobRemoval(get, id);
  }
  if (payload.timedOut) {
    scheduleTimedOutJobRemoval(get, payload.jobId);
  }
  for (const st of starts) {
    startHydratedDownloadJob(get, set, st.id, st.url, st.resume);
  }
  announceStorageBlocks(get, storageBlocked);

  sweepBatchRetries(get, set);

  if (playlistSidecarJob && playlistSidecarStatus) {
    updatePlaylistDownloadSidecarFromJob(
      get().downloadJobs,
      playlistSidecarJob,
      playlistSidecarStatus,
    );
  }

  if (finishedUrl) {
    evictDownloadJobMetadataCacheWhenIdle(
      finishedUrl,
      get().downloadJobs,
      heroUrlBeforeFinish || get().url,
    );
  }

  {
    const entryPoint = mapEnqueueSourceToEntryPoint(finishedJobBefore.enqueueSource);
    const retries = Math.max(0, (finishedJobBefore.attemptCount ?? 1) - 1);
    if (!payload.success) {
      recordActivity({
        kind: "download_failed",
        errorClass: classifyDownloadError(payload.error ?? finishedJobBefore.error),
        entryPoint,
        retries,
      });
    }
  }

  if (payload.success) {
    const upserted = mediaFileFromDownloadFinish(
      payload.outputPath,
      finishedJobBefore,
      finishedUrl,
    );
    {
      const entryPoint = mapEnqueueSourceToEntryPoint(finishedJobBefore.enqueueSource);
      const retries = Math.max(0, (finishedJobBefore.attemptCount ?? 1) - 1);
      const meta = finishedJobBefore.metadata;
      const audioOnly =
        finishedJobBefore.options.audioOnly === true ||
        (payload.outputPath ? isAudioOnlyPath(payload.outputPath) : false);
      const bytes =
        finishedJobBefore.progress?.downloadedBytes ??
        finishedJobBefore.progress?.totalBytes ??
        meta?.fileSizeBytes ??
        undefined;
      const resumedBytes =
        typeof finishedJobBefore.resumedBytes === "number" && finishedJobBefore.resumedBytes > 0
          ? finishedJobBefore.resumedBytes
          : undefined;
      const elapsedMs =
        finishedJobBefore.downloadingSince != null
          ? Math.max(0, Date.now() - finishedJobBefore.downloadingSince)
          : undefined;
      const transferred =
        bytes != null ? Math.max(0, bytes - (resumedBytes ?? 0)) : undefined;
      const avgBps =
        transferred != null && elapsedMs != null && elapsedMs > 0
          ? (transferred * 1000) / elapsedMs
          : undefined;
      const container = payload.outputPath?.includes(".")
        ? payload.outputPath.split(".").pop()?.toLowerCase()
        : undefined;
      const formatSpec = finishedJobBefore.options.format?.trim() || undefined;
      recordActivity({
        kind: "download_finished",
        itemId: upserted?.sourceId ?? undefined,
        jobId: finishedJobBefore.id,
        videoId: finishedUrl
          ? extractYouTubeVideoId(finishedUrl) ?? undefined
          : upserted?.sourceId ?? undefined,
        title: meta?.title?.trim() || finishedJobBefore.title?.trim() || undefined,
        channelId: meta?.channelId?.trim() || undefined,
        channelName: meta?.channel?.trim() || meta?.uploader?.trim() || undefined,
        mediaKind: audioOnly ? "audio" : "video",
        quality: qualityLabelFromHeight(meta?.height, audioOnly),
        formatSpec,
        container,
        bytes,
        mediaDurationSec: meta?.duration != null && meta.duration > 0 ? meta.duration : undefined,
        elapsedMs,
        avgBps,
        peakBps: finishedJobBefore.peakBps,
        entryPoint,
        resumed: (resumedBytes ?? 0) > 0,
        resumedBytes,
        retries,
      });
    }
    if (upserted) {
      get().upsertGalleryMediaFile(upserted);
      tagFreshDownload(upserted, finishedJobBefore, finishedUrl, get().settings.games);
      const pendingGame = takePendingGameTag(upserted.sourceId);
      if (pendingGame && get().settings.games.some((g) => g.id === pendingGame.gameId)) {
        tagVideo(upserted, gameTagId(pendingGame.gameId));
      }
      if (finishedJobBefore.options.playlistOutputFolder?.trim()) {
        announcePlaylistArrival(finishedJobBefore, upserted.path);
      } else if (!isAudioOnlyPath(upserted.path)) {
        announceLibraryArrival(
          upserted.path,
          jobThumbnailUrl(finishedJobBefore),
          jobDisplayTitle(finishedJobBefore),
        );
      }
    } else {
      void get().fetchEntries({
        manageLoadingStart: false,
        skipPosterBackfill: true,
        skipScrubBackfill: true,
      });
    }
    void deliverUserNotification(
      {
        dedupeKey: `download-finished:${payload.jobId}`,
        body: "Download finished. Your file is ready.",
        inAppBody: "Complete",
        kind: "info",
        inAppOnly: true,
      },
      (message, type) => get().notify(message, type),
    );
    recordDownloadNotification("download-finished", {
      ...finishedJobNotificationInfo(finishedJobBefore, finishedUrl),
      outputPath: payload.outputPath,
    });
    void get().refreshStorageStats();
  } else if (payload.timedOut) {
    void deliverUserNotification(
      {
        dedupeKey: `download-timed-out:${payload.jobId}`,
        body: DOWNLOAD_TIMED_OUT_MESSAGE,
        kind: "warning",
      },
      (message, type) => get().notify(message, type),
    );
    recordDownloadNotification("download-timed-out", {
      ...finishedJobNotificationInfo(finishedJobBefore, finishedUrl),
      error: DOWNLOAD_TIMED_OUT_MESSAGE,
    });
  } else {
    const rawError = payload.error ?? "Download failed";
    const action = notifyDownloadFailed(get, payload.jobId, rawError);
    recordDownloadNotification("download-failed", {
      ...finishedJobNotificationInfo(finishedJobBefore, finishedUrl),
      error: stripFailurePrefix(rawError),
      signIn: action === "sign-in",
    });
  }
}
