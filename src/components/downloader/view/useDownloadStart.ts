import { useCallback, type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { DuplicateMatch } from "../../../duplicateDownload";
import { applyReplaceBeforeDownload } from "../../../replaceLibraryDownload";
import { buildPlaylistEnqueuePlan } from "../../../playlistDownloadPlan";
import { prepareVideoPlaylistFolder } from "../../../lib/videoPlaylistSidecar";
import { rememberPlaylistFolderTitle } from "../../../lib/playlistFlyTargets";
import { getPlaylistPreviewState } from "../../../lib/playlistPreviewState";
import { STORAGE_FULL_NOTIFY } from "../../../lib/storageBlocks";
import { recordStorageFullRefusal } from "../../../notifications/sources/downloadItems";
import { resumePausedDownloadJobs } from "../../../store/downloadQueue/queueRunControl";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import type { RuforgeSettings } from "../../../store/types";
import { deliverUserNotification } from "../../../systemNotify";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import type { DuplicateDownloadChoice } from "../../DuplicateDownloadDialog";
import { captureHeroPlaylistBatch } from "../captureHeroPlaylistBatch";
import type { useDownloadEnqueue } from "./useDownloadEnqueue";

type DownloadStartInput = {
  settingsRef: MutableRefObject<RuforgeSettings>;
  internalDir: string;
  storageBlocksNewDownloads: boolean;
  libraryDuplicate: DuplicateMatch | null;
  playlistItemAudioOverrides: Record<string, boolean>;
  downloadStartPending: boolean;
  setDownloadStartPending: Dispatch<SetStateAction<boolean>>;
  pendingDownloadUrlRef: MutableRefObject<string | null>;
  downloadStartInflightRef: MutableRefObject<boolean>;
  promptDuplicateChoice: (match: DuplicateMatch) => Promise<DuplicateDownloadChoice>;
  enqueue: Pick<
    ReturnType<typeof useDownloadEnqueue>,
    "resolveDuplicate" | "startDownloadForUrl" | "resolveHeroAudioOnly"
  >;
};

export function useDownloadStart({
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
  enqueue: { resolveDuplicate, startDownloadForUrl, resolveHeroAudioOnly },
}: DownloadStartInput) {
  const outputDir = useRuforgeStore((s) => s.outputDir);
  const notify = useRuforgeStore((s) => s.notify);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const setDownloaderUrl = useRuforgeStore((s) => s.setDownloaderUrl);
  const setDownloaderUrlSourceHint = useRuforgeStore((s) => s.setDownloaderUrlSourceHint);
  const setDownloaderFocusedJobId = useRuforgeStore((s) => s.setDownloaderFocusedJobId);
  const pumpDownloadQueue = useRuforgeStore((s) => s.pumpDownloadQueue);
  const skipDownloadJobAsLibraryDuplicate = useRuforgeStore(
    (s) => s.skipDownloadJobAsLibraryDuplicate,
  );
  const releaseHeldDownloadJobs = useRuforgeStore((s) => s.releaseHeldDownloadJobs);

  const executeDownloadStart = useCallback(async () => {
    if (downloadStartInflightRef.current) return;
    downloadStartInflightRef.current = true;
    try {
    const st0 = useRuforgeStore.getState();
    const barUrl = st0.url.trim();
    const focused = st0.focusedJobId
      ? st0.downloadJobs.find((j) => j.id === st0.focusedJobId)
      : null;
    const effectiveUrl = barUrl || focused?.url?.trim() || "";
    if (!effectiveUrl) return;

    const vi = st0.videoInfo;
    const playlistItems = vi?.isPlaylist ? vi.playlistItems : undefined;

    if (playlistItems && playlistItems.length > 0) {
      const plan = buildPlaylistEnqueuePlan(
        playlistItems,
        st0.entries,
        playlistItemAudioOverrides,
        resolveHeroAudioOnly(),
        settingsRef.current.skipDuplicatesAutomatically,
        getPlaylistPreviewState().excluded,
      );

      if (plan.toDownload.length === 0) {
        if (plan.duplicates.length > 0) {
          notify(
            settingsRef.current.skipDuplicatesAutomatically
              ? "All videos in this playlist are already in your library."
              : "No new videos to download. Resolve duplicates in library first.",
            "info",
          );
        } else {
          notify("No downloadable videos found in this playlist.", "warning");
        }
        return;
      }

      const folder = await prepareVideoPlaylistFolder({
        outputDir: saveToInternal ? internalDir : outputDir,
        title: vi?.title ?? "playlist",
        sourceUrl: effectiveUrl,
        items: plan.toDownload,
      });
      rememberPlaylistFolderTitle(folder, vi?.title ?? "playlist");
      captureHeroPlaylistBatch({
        videoInfo: vi,
        heroUrl: barUrl || effectiveUrl,
        heroAudioOnly: resolveHeroAudioOnly(),
        overrides: playlistItemAudioOverrides,
        items: plan.toDownload,
        folder,
      });
      let batchChoice: Exclude<DuplicateDownloadChoice, "cancel"> | null = null;
      let started = 0;
      const skipped = settingsRef.current.skipDuplicatesAutomatically
        ? plan.duplicates.length
        : 0;

      for (const item of plan.toDownload) {
        const duplicate = await resolveDuplicate(item.url);
        if (duplicate && !settingsRef.current.skipDuplicatesAutomatically) {
          if (batchChoice === null) {
            const choice = await promptDuplicateChoice(duplicate);
            if (choice === "cancel") return;
            batchChoice = choice;
          }
        } else if (duplicate) {
          continue;
        }

        await startDownloadForUrl(item.url, batchChoice ?? "replace", {
          title: item.title,
          audioOnly: item.audioOnly,
          playlistOutputFolder: folder,
          playlistTitle: vi?.title,
          playlistSourceUrl: effectiveUrl,
          playlistIndex: item.index,
          playlistIndexWidth: plan.indexWidth,
          enqueueSource: "heroPlaylistDownload",
          skipBatchCapture: true,
        });
        started += 1;
      }

      if (skipped > 0 && started > 0) {
        notify(
          `Skipped ${skipped} duplicate(s), started ${started} download(s).`,
          "info",
        );
      } else if (skipped > 0 && started === 0) {
        notify("All videos in this playlist are already in your library.", "info");
      }
      return;
    }

    const duplicate =
      (barUrl && libraryDuplicate && youtubeUrlsMatch(barUrl, effectiveUrl)
        ? libraryDuplicate
        : null) ?? (await resolveDuplicate(effectiveUrl));
    if (!duplicate) {
      await startDownloadForUrl(effectiveUrl);
      return;
    }
    if (settingsRef.current.skipDuplicatesAutomatically) {
      notify("This video is already in your library.", "info");
      return;
    }

    const choice = await promptDuplicateChoice(duplicate);
    if (choice === "cancel") return;
    await startDownloadForUrl(effectiveUrl, choice);
    } finally {
      downloadStartInflightRef.current = false;
      const pending = pendingDownloadUrlRef.current;
      if (pending) {
        const armed = useRuforgeStore.getState().downloadJobs.some(
          (j) =>
            youtubeUrlsMatch(j.url, pending) &&
            (j.status === "downloading" ||
              j.status === "paused" ||
              (j.status === "queued" && j.approval === "auto")),
        );
        if (!armed) {
          pendingDownloadUrlRef.current = null;
          setDownloadStartPending(false);
        }
      }
    }
  }, [
    libraryDuplicate,
    resolveDuplicate,
    startDownloadForUrl,
    notify,
    promptDuplicateChoice,
    playlistItemAudioOverrides,
    resolveHeroAudioOnly,
    saveToInternal,
    internalDir,
    outputDir,
    settingsRef,
    downloadStartInflightRef,
    pendingDownloadUrlRef,
    setDownloadStartPending,
  ]);

  const handleDownloadClick = useCallback(async () => {
    if (storageBlocksNewDownloads) {
      void deliverUserNotification(
        { dedupeKey: "storage-full", body: STORAGE_FULL_NOTIFY, kind: "warning" },
        notify,
      );
      const st = useRuforgeStore.getState();
      const barUrl = st.url.trim();
      recordStorageFullRefusal(
        barUrl.startsWith("http")
          ? { url: barUrl, title: st.videoInfo?.title, thumbnail: st.videoInfo?.thumbnail }
          : undefined,
      );
      return;
    }

    const st0 = useRuforgeStore.getState();
    const barUrl = st0.url.trim();
    const focused = st0.focusedJobId
      ? st0.downloadJobs.find((j) => j.id === st0.focusedJobId)
      : null;
    const effectiveUrlEarly = barUrl || focused?.url?.trim() || "";

    // Spam clicks while a start is already armed: acknowledge once, ignore the rest.
    if (
      downloadStartPending &&
      pendingDownloadUrlRef.current &&
      effectiveUrlEarly &&
      youtubeUrlsMatch(pendingDownloadUrlRef.current, effectiveUrlEarly)
    ) {
      return;
    }

    const heldBatch = st0.downloadJobs.filter(
      (j) => j.status === "queued" && j.approval === "held",
    );
    const barMatchesHeld =
      heldBatch.length > 0 &&
      (!barUrl || heldBatch.some((j) => youtubeUrlsMatch(j.url, barUrl)));

    if (heldBatch.length > 1 && barMatchesHeld) {
      const ordered = [...heldBatch].sort((a, b) => a.createdAt - b.createdAt);
      const toStart: string[] = [];
      for (const job of ordered) {
        const duplicate = await resolveDuplicate(job.url);
        if (!duplicate) {
          toStart.push(job.id);
          continue;
        }
        if (settingsRef.current.skipDuplicatesAutomatically) {
          skipDownloadJobAsLibraryDuplicate(job.id);
          continue;
        }
        const choice = await promptDuplicateChoice(duplicate);
        if (choice === "cancel") continue;
        const replaced = await applyReplaceBeforeDownload(job.url, choice);
        if (!replaced.ok) {
          notify(replaced.reason, "warning");
          continue;
        }
        toStart.push(job.id);
      }
      if (toStart.length === 0) {
        pendingDownloadUrlRef.current = null;
        setDownloadStartPending(false);
        return;
      }
      const firstId = toStart[0]!;
      const first =
        useRuforgeStore.getState().downloadJobs.find((j) => j.id === firstId) ??
        ordered.find((j) => j.id === firstId)!;
      pendingDownloadUrlRef.current = first.url;
      setDownloadStartPending(true);
      // The review list also shows rows a restart paused mid-download; Download takes them along.
      await resumePausedDownloadJobs(useRuforgeStore.getState);
      releaseHeldDownloadJobs();
      setDownloaderFocusedJobId(first.id);
      setDownloaderUrl(first.url);
      setDownloaderUrlSourceHint("explorer");
      pumpDownloadQueue();
      return;
    }

    const effectiveUrl = effectiveUrlEarly;
    if (!effectiveUrl) return;

    // Immediate feedback before any await (duplicate scan used to hang here silently).
    pendingDownloadUrlRef.current = effectiveUrl;
    setDownloadStartPending(true);

    const heroInfoUrl = st0.videoInfoUrl;
    const heroReady =
      Boolean(st0.videoInfo) &&
      Boolean(heroInfoUrl) &&
      heroInfoUrl != null &&
      youtubeUrlsMatch(heroInfoUrl, effectiveUrl) &&
      !st0.metadataLoading &&
      !getPlaylistPreviewState().listing;

    if (!heroReady) {
      return;
    }

    await executeDownloadStart();
  }, [
    storageBlocksNewDownloads,
    notify,
    releaseHeldDownloadJobs,
    pumpDownloadQueue,
    setDownloaderFocusedJobId,
    setDownloaderUrl,
    setDownloaderUrlSourceHint,
    downloadStartPending,
    executeDownloadStart,
    resolveDuplicate,
    promptDuplicateChoice,
    skipDownloadJobAsLibraryDuplicate,
    settingsRef,
    pendingDownloadUrlRef,
    setDownloadStartPending,
  ]);

  return { executeDownloadStart, handleDownloadClick };
}
