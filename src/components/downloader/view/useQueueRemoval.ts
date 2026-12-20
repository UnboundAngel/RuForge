import { useCallback, useMemo, type Dispatch, type SetStateAction } from "react";
import type { DownloadJob } from "../../../downloadQueue";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { youtubeUrlsMatch } from "../../../youtubeUrl";
import { askConfirm } from "../../confirmApi";
import { queueLinkOf } from "./queueLink";

type QueueRemovalInput = {
  batchQueueJobs: DownloadJob[];
  /** Queued downloads is on screen, so its rows are what the hero shows. */
  batchShown: boolean;
  batchTitle: string | null;
  focusedJob: DownloadJob | null;
  setBatchQueueJobIds: Dispatch<SetStateAction<string[] | null>>;
  setBatchQueueSnapshots: Dispatch<SetStateAction<Record<string, { thumbnail: string; title: string }>>>;
  handleClearUrl: () => void;
};

function waitsToDownload(job: DownloadJob): boolean {
  return job.status === "queued" || job.status === "paused";
}

/**
 * The waiting rows the hero shows and the link they came from. The bar URL lives only in memory, so after a reload
 * the link comes from the rows.
 */
export function useQueueRemoval({
  batchQueueJobs,
  batchShown,
  batchTitle,
  focusedJob,
  setBatchQueueJobIds,
  setBatchQueueSnapshots,
  handleClearUrl,
}: QueueRemovalInput) {
  const removeDownloadJob = useRuforgeStore((s) => s.removeDownloadJob);
  const url = useRuforgeStore((s) => s.url);

  const targets = useMemo(() => {
    if (batchShown) return batchQueueJobs;
    if (!focusedJob || !waitsToDownload(focusedJob)) return [];
    // A different pasted link takes over the hero, so the focused row is not what Remove would point at.
    const bar = url.trim();
    return !bar || youtubeUrlsMatch(bar, focusedJob.url) ? [focusedJob] : [];
  }, [batchShown, batchQueueJobs, focusedJob, url]);

  const queueLink = useMemo(() => queueLinkOf(targets), [targets]);

  const removeQueued = useCallback(async () => {
    const ids = targets.map((j) => j.id);
    if (ids.length === 0) return;
    if (ids.length > 1) {
      const approved = await askConfirm({
        title: "Remove from queue?",
        message: "Nothing you already downloaded is deleted.",
        confirmLabel: "Remove",
        cancelLabel: "Cancel",
        item: { title: batchTitle ?? undefined, detail: `${ids.length} videos` },
        theme: "app",
      });
      if (!approved) return;
    }
    const bar = useRuforgeStore.getState().url.trim();
    setBatchQueueJobIds(null);
    setBatchQueueSnapshots({});
    // A row that started while the dialog was open is stopped first by removeDownloadJob.
    for (const id of ids) void removeDownloadJob(id, { manual: true });
    if (bar && queueLink && youtubeUrlsMatch(bar, queueLink)) handleClearUrl();
  }, [
    targets,
    batchTitle,
    queueLink,
    removeDownloadJob,
    setBatchQueueJobIds,
    setBatchQueueSnapshots,
    handleClearUrl,
  ]);

  return { queueLink, queuedRemovable: targets.length > 0, removeQueued };
}
