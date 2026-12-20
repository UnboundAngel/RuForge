import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import {
  buildDownloadJobOptions,
  patchDownloadJobOptionsForAudio,
  videoInfoToDownloadJobSnapshot,
  type DownloadEnqueueSource,
  type PlaylistBatchEnqueueMeta,
} from "../../../downloadQueue";
import { findLibraryDuplicate, type DuplicateMatch } from "../../../duplicateDownload";
import { downloadJobSnapshotFromPlaylistItems } from "../../../playlistDownloadPlan";
import { applyReplaceBeforeDownload } from "../../../replaceLibraryDownload";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import {
  commitLastDownloadBatchFromJobs,
  devBatchToolsEnabled,
  isDevReplaySimulateActive,
} from "../../../lib/devLastDownloadBatch";
import type { DuplicateDownloadChoice } from "../../DuplicateDownloadDialog";

export type QuickEnqueueHint =
  | null
  | "empty"
  | "conflict"
  | "library_skip"
  | "storage_full"
  | "wait_metadata";

type DownloadEnqueueInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  internalDir: string;
  storageBlocksNewDownloads: boolean;
  promptDuplicateChoice: (match: DuplicateMatch) => Promise<DuplicateDownloadChoice>;
  setQuickEnqueueHint: Dispatch<SetStateAction<QuickEnqueueHint>>;
};

export function useDownloadEnqueue({
  settingsRef,
  internalDir,
  storageBlocksNewDownloads,
  promptDuplicateChoice,
  setQuickEnqueueHint,
}: DownloadEnqueueInput) {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const notify = useRuforgeStore((s) => s.notify);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const enqueueDownload = useRuforgeStore((s) => s.enqueueDownload);
  const fetchEntries = useRuforgeStore((s) => s.fetchEntries);
  const pumpDownloadQueue = useRuforgeStore((s) => s.pumpDownloadQueue);
  const releaseHeldDownloadJobs = useRuforgeStore((s) => s.releaseHeldDownloadJobs);
  const resumeDownloadJob = useRuforgeStore((s) => s.resumeDownloadJob);

  const enqueueDownloadOnly = useCallback(
    (
      targetUrl: string,
      choice: Exclude<DuplicateDownloadChoice, "cancel"> = "replace",
      meta?: PlaylistBatchEnqueueMeta & {
        approval?: "auto" | "pending" | "held";
      },
      audioOnly?: boolean,
    ) => {
      const s = settingsRef.current;
      if (!targetUrl || storageBlocksNewDownloads) return "";
      const outputPath = saveToInternal ? internalDir : outputDir;
      let options = buildDownloadJobOptions(s, outputPath, choice);
      if (audioOnly !== undefined) {
        options = patchDownloadJobOptionsForAudio(options, audioOnly, s);
      }
      if (meta?.playlistOutputFolder) {
        options = {
          ...options,
          playlistOutputFolder: meta.playlistOutputFolder,
          playlistTitle: meta.playlistTitle ?? null,
          playlistSourceUrl: meta.playlistSourceUrl ?? null,
          playlistIndex: meta.playlistIndex ?? null,
          playlistIndexWidth: meta.playlistIndexWidth ?? null,
        };
      }
      const st = useRuforgeStore.getState();
      let snapshot =
        youtubeUrlsMatch(targetUrl, st.url) && st.videoInfo
          ? videoInfoToDownloadJobSnapshot(st.videoInfo, options.audioOnly)
          : undefined;
      if (!snapshot && st.videoInfo?.playlistItems?.length) {
        snapshot =
          downloadJobSnapshotFromPlaylistItems(
            targetUrl,
            st.videoInfo.playlistItems,
            options.audioOnly,
          ) ?? undefined;
      }
      const batchTitle = meta?.title?.trim();
      if (!snapshot && batchTitle) {
        snapshot = {
          title: batchTitle,
          thumbnail: "",
          duration: 0,
          isPlaylist: false,
        };
      }
      const approval = meta?.approval ?? "auto";
      return enqueueDownload(targetUrl, options, {
        snapshot,
        title: meta?.title,
        approval,
        enqueueSource: meta?.enqueueSource,
        ...(isDevReplaySimulateActive() ? { devSimulateDownload: true } : {}),
      });
    },
    [storageBlocksNewDownloads, outputDir, internalDir, enqueueDownload, saveToInternal, settingsRef],
  );

  /** Turn the hero URL bar into a queued job when adding another URL, so the first link is not lost. */
  const promoteStagedBarToDownloadQueue = useCallback(async () => {
    const st = useRuforgeStore.getState();
    const staged = st.url.trim();
    if (!staged.startsWith("http")) return;
    if (st.downloadJobs.some((j) => youtubeUrlsMatch(j.url, staged))) return;
    if (!st.videoInfo || st.metadataLoading) {
      setQuickEnqueueHint("wait_metadata");
      return;
    }
    const duplicate = findLibraryDuplicate(staged, st.entries);
    if (duplicate) {
      if (settingsRef.current.skipDuplicatesAutomatically) return;
      const choice = await promptDuplicateChoice(duplicate);
      if (choice === "cancel") return;
      const replaced = await applyReplaceBeforeDownload(staged, choice);
      if (!replaced.ok) {
        notify(replaced.reason, "warning");
        return;
      }
      enqueueDownloadOnly(staged, choice, {
        approval: "held",
        enqueueSource: "heroUrlStaging",
      });
      return;
    }
    enqueueDownloadOnly(staged, "replace", {
      approval: "held",
      enqueueSource: "heroUrlStaging",
    });
  }, [enqueueDownloadOnly, setQuickEnqueueHint, notify, promptDuplicateChoice, settingsRef]);

  const resolveHeroAudioOnly = useCallback(() => {
    const st = useRuforgeStore.getState();
    const bar = st.url.trim();
    const focused = st.focusedJobId
      ? st.downloadJobs.find((j) => j.id === st.focusedJobId)
      : null;
    const movable = (j: (typeof st.downloadJobs)[number]) =>
      j.status === "queued" || j.status === "paused";
    const row =
      focused && movable(focused)
        ? focused
        : bar.startsWith("http")
          ? st.downloadJobs.find((j) => movable(j) && youtubeUrlsMatch(j.url, bar))
          : null;
    if (row) return row.options.audioOnly === true;
    return settingsRef.current.downloadAudioOnly === true;
  }, [settingsRef]);

  const startDownloadForUrl = useCallback(
    async (
      targetUrl: string,
      choice: Exclude<DuplicateDownloadChoice, "cancel"> = "replace",
      meta?: {
        title?: string;
        audioOnly?: boolean;
        playlistOutputFolder?: string;
        playlistTitle?: string;
        playlistSourceUrl?: string;
        playlistIndex?: number;
        playlistIndexWidth?: number;
        enqueueSource?: DownloadEnqueueSource;
        skipBatchCapture?: boolean;
      },
    ) => {
      const replaced = await applyReplaceBeforeDownload(targetUrl, choice);
      if (!replaced.ok) {
        notify(replaced.reason, "warning");
        return;
      }
      const audioOnly = meta?.audioOnly ?? resolveHeroAudioOnly();
      const stEnqueue = useRuforgeStore.getState();
      const enqueueSource =
        meta?.enqueueSource ??
        (meta?.playlistOutputFolder != null
          ? "heroPlaylistDownload"
          : stEnqueue.urlSourceHint === "clipboard"
            ? "heroClipboardPaste"
            : "heroSingleDownload");
      const jobId = enqueueDownloadOnly(
        targetUrl,
        choice,
        {
          title: meta?.title,
          approval: "auto",
          playlistOutputFolder: meta?.playlistOutputFolder,
          playlistTitle: meta?.playlistTitle,
          playlistSourceUrl: meta?.playlistSourceUrl,
          playlistIndex: meta?.playlistIndex,
          playlistIndexWidth: meta?.playlistIndexWidth,
          enqueueSource,
        },
        audioOnly,
      );
      if (!jobId) return;
      const heldCount = stEnqueue.downloadJobs.filter(
        (j) => j.status === "queued" && j.approval === "held",
      ).length;
      if (heldCount === 0 && devBatchToolsEnabled() && !meta?.skipBatchCapture) {
        const job = useRuforgeStore.getState().downloadJobs.find((j) => j.id === jobId);
        if (job) {
          commitLastDownloadBatchFromJobs([job], {
            heroUrl: stEnqueue.url,
            heroVideoInfo:
              stEnqueue.videoInfo != null
                ? videoInfoToDownloadJobSnapshot(stEnqueue.videoInfo, audioOnly)
                : null,
          });
        }
      }
      releaseHeldDownloadJobs();
      const job = useRuforgeStore.getState().downloadJobs.find((j) => j.id === jobId);
      if (job?.status === "paused") {
        await resumeDownloadJob(jobId);
      } else {
        pumpDownloadQueue();
      }
    },
    [
      enqueueDownloadOnly,
      releaseHeldDownloadJobs,
      resumeDownloadJob,
      pumpDownloadQueue,
      resolveHeroAudioOnly,
      notify,
    ],
  );

  const resolveDuplicate = useCallback(
    async (targetUrl: string): Promise<DuplicateMatch | null> => {
      const list = useRuforgeStore.getState().entries;
      if (list.length === 0) {
        // Never block Download on a cold gallery scan; auto-skip still runs in
        // startHydratedDownloadJob after the job is visibly promoted.
        void fetchEntries({ manageLoadingStart: false, skipPosterBackfill: true });
        return null;
      }
      return findLibraryDuplicate(targetUrl, list);
    },
    [fetchEntries],
  );

  return {
    enqueueDownloadOnly,
    promoteStagedBarToDownloadQueue,
    resolveHeroAudioOnly,
    startDownloadForUrl,
    resolveDuplicate,
  };
}
