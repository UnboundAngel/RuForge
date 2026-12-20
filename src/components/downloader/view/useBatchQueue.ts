import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { downloadJobMediaNeedsHydration, type DownloadJob } from "../../../downloadQueue";
import { findLibraryDuplicate } from "../../../duplicateDownload";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import {
  queuedJobSizePendingSnapshot,
  startQueuedJobSizeFill,
  subscribeQueuedJobSizeFill,
} from "../../../store/downloadQueue/sizeFill";
import { jobWaitsForUser } from "../../../store/downloadQueue/queueRunControl";
import { downloadJobEstimateBytes } from "../../../storageFit";
import { compareBatchQueueJobs } from "../batchQueueOrder";
import { sanitizeCarouselDisplayTitle } from "../downloaderFormat";
import { sharedJobValue } from "./queueLink";

function heldCount(jobs: DownloadJob[]): number {
  return jobs.filter((j) => j.status === "queued" && j.approval === "held").length;
}

/**
 * The one playlist every queued row came from. Queues saved before the title was kept fall back to the playlist's
 * folder name, which is the title with unsafe characters swapped out.
 */
function sharedPlaylistTitle(jobs: DownloadJob[]): string | null {
  return sharedJobValue(jobs, (j) => j.options.playlistTitle?.trim() || j.options.playlistOutputFolder);
}

export function useBatchQueue(anyDownloading: boolean) {
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const entries = useRuforgeStore((s) => s.entries);
  const setDownloadJobAudioOnly = useRuforgeStore((s) => s.setDownloadJobAudioOnly);
  const sizePending = useSyncExternalStore(
    subscribeQueuedJobSizeFill,
    queuedJobSizePendingSnapshot,
  );
  const [batchQueueJobIds, setBatchQueueJobIds] = useState<string[] | null>(null);
  const [batchQueueSnapshots, setBatchQueueSnapshots] = useState<
    Record<string, { thumbnail: string; title: string }>
  >({});

  useEffect(() => {
    if (heldCount(downloadJobs) > 1) {
      setBatchQueueJobIds(downloadJobs.filter(jobWaitsForUser).sort(compareBatchQueueJobs).map((j) => j.id));
      return;
    }

    const pipeline = downloadJobs
      .filter(
        (j) =>
          j.status === "queued" || j.status === "downloading" || j.status === "paused",
      )
      .sort(compareBatchQueueJobs);

    setBatchQueueJobIds((prev) => {
      if (pipeline.length > 1) {
        const pipelineIds = new Set(pipeline.map((j) => j.id));
        if (prev && prev.length > 1) {
          const merged = prev.filter((id) => pipelineIds.has(id));
          for (const j of pipeline) {
            if (!merged.includes(j.id)) merged.push(j.id);
          }
          return merged.length > 1 ? merged : null;
        }
        return pipeline.map((j) => j.id);
      }
      // Drop batch chrome once the active pipeline is a single job (or empty).
      return null;
    });
  }, [downloadJobs]);

  const batchQueueJobs = useMemo(() => {
    const active = (ids: string[]) => {
      const jobs = downloadJobs.filter(
        (j) =>
          ids.includes(j.id) &&
          (j.status === "queued" || j.status === "downloading" || j.status === "paused"),
      );
      return ids
        .map((id) => jobs.find((j) => j.id === id))
        .filter((j): j is DownloadJob => j != null);
    };
    if (batchQueueJobIds && batchQueueJobIds.length > 1) {
      return active(batchQueueJobIds);
    }
    return heldCount(downloadJobs) > 1 ? downloadJobs.filter(jobWaitsForUser) : [];
  }, [downloadJobs, batchQueueJobIds]);

  const batchQueueActive = batchQueueJobs.length > 1;

  const batchQueuePlaylistView = useMemo(() => {
    if (batchQueueJobs.length <= 1 || anyDownloading) return null;
    const playlistItems = batchQueueJobs.map((job) => {
      const m = job.metadata;
      const rawTitle = (job.title ?? m?.title ?? "").trim();
      return {
        title: rawTitle || job.url,
        thumbnail: m?.thumbnail ?? "",
        duration: m?.duration ?? 0,
        webpageUrl: job.url,
        id: job.id,
        fileSizeBytes: m?.fileSizeBytes ?? null,
        fileSizeBytesAudio: m?.fileSizeBytesAudio ?? null,
        fileSizeBytesVideo: m?.fileSizeBytesVideo ?? null,
      };
    });
    const duration = playlistItems.reduce((sum, item) => sum + (item.duration || 0), 0);
    return {
      title: sharedPlaylistTitle(batchQueueJobs) ?? "Queued downloads",
      duration,
      fileSizeBytes: null as number | null,
      isPlaylist: true as const,
      playlistItems,
      loading: false as const,
    };
  }, [anyDownloading, batchQueueJobs]);

  useEffect(() => {
    if (!batchQueueJobIds || batchQueueJobIds.length <= 1) {
      setBatchQueueSnapshots({});
      return;
    }
    setBatchQueueSnapshots((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const id of batchQueueJobIds) {
        const job = downloadJobs.find((j) => j.id === id);
        if (!job) continue;
        const m = job.metadata;
        const title = (job.title ?? m?.title ?? job.url).trim();
        const thumbnail = m?.thumbnail ?? "";
        const existing = next[id];
        if (!existing || existing.thumbnail !== thumbnail || existing.title !== title) {
          next[id] = { thumbnail, title };
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [batchQueueJobIds, downloadJobs]);

  const batchDownloadCarousel = useMemo(() => {
    if (!batchQueueJobIds || batchQueueJobIds.length <= 1) return null;

    const finishedCount = batchQueueJobIds.filter(
      (id) => !downloadJobs.some((j) => j.id === id),
    ).length;
    const pendingInBatch = batchQueueJobIds.some((id) => {
      const j = downloadJobs.find((x) => x.id === id);
      return (
        j &&
        (j.status === "queued" || j.status === "downloading" || j.status === "paused")
      );
    });
    if (!pendingInBatch && finishedCount === 0) return null;
    if (finishedCount >= batchQueueJobIds.length) return null;

    const items = batchQueueJobIds.map((id) => {
      const snap = batchQueueSnapshots[id];
      const job = downloadJobs.find((j) => j.id === id);
      const rawTitle = snap?.title ?? job?.metadata?.title ?? job?.title ?? "";
      const thumbnail = snap?.thumbnail ?? job?.metadata?.thumbnail ?? "";
      const safeTitle = sanitizeCarouselDisplayTitle(rawTitle);
      const needsHydration =
        downloadJobMediaNeedsHydration(job?.metadata ?? null) || !thumbnail.trim() || !safeTitle;
      return {
        thumbnail,
        title: safeTitle,
        needsHydration,
        fillPct: job?.status === "downloading" ? (job.progress?.percentage ?? 0) : null,
      };
    });

    let currentIndex = batchQueueJobIds.findIndex(
      (id) => downloadJobs.find((j) => j.id === id)?.status === "downloading",
    );
    if (currentIndex < 0) {
      const queuedNext = batchQueueJobIds.findIndex((id) => {
        const j = downloadJobs.find((x) => x.id === id);
        return j && (j.status === "queued" || j.status === "paused");
      });
      currentIndex =
        queuedNext >= 0
          ? queuedNext
          : Math.min(finishedCount, batchQueueJobIds.length - 1);
    }

    return {
      items,
      currentIndex,
      totalItems: batchQueueJobIds.length,
      collectionTitle: "Queued downloads",
    };
  }, [batchQueueJobIds, batchQueueSnapshots, downloadJobs]);

  /** Held staging is a review queue (Download still required), not a transfer. */
  const batchIsHeldOnly = batchQueueJobs.length > 0 && batchQueueJobs.every(jobWaitsForUser);

  const batchQueueSize = useMemo(() => {
    if (batchQueueJobs.length <= 1) return null;
    const out = {
      bytes: 0,
      known: 0,
      total: batchQueueJobs.length,
      /** A sizeless row is still hydrating, so its size can still land. */
      arriving: false,
      notEnoughStorage: 0,
      /** Every blocked row is over the Settings storage limit, not out of disk. */
      overLimitOnly: true,
    };
    for (const job of batchQueueJobs) {
      const est = downloadJobEstimateBytes(job);
      if (est != null) {
        out.bytes += est;
        out.known += 1;
      } else if (downloadJobMediaNeedsHydration(job.metadata) || sizePending(job)) {
        out.arriving = true;
      }
      if (job.storageBlock) out.notEnoughStorage += 1;
      if (job.storageBlock === "disk") out.overLimitOnly = false;
    }
    return out;
  }, [batchQueueJobs, sizePending]);

  const sizeFillWanted = batchQueuePlaylistView != null;
  const queuedCount = batchQueueJobs.length;
  useEffect(() => {
    if (!sizeFillWanted || queuedCount === 0) return;
    return startQueuedJobSizeFill(useRuforgeStore.getState, useRuforgeStore.setState);
  }, [sizeFillWanted, queuedCount]);

  const toggleBatchQueueJobAudio = useCallback(
    (jobId: string, audioOnly: boolean) => {
      setDownloadJobAudioOnly(jobId, audioOnly);
    },
    [setDownloadJobAudioOnly],
  );

  const isBatchQueueJobDuplicate = useCallback(
    (watchUrl: string | undefined) => {
      if (!watchUrl?.trim()) return false;
      return Boolean(findLibraryDuplicate(watchUrl, entries));
    },
    [entries],
  );

  return {
    batchQueueJobIds,
    setBatchQueueJobIds,
    setBatchQueueSnapshots,
    batchQueueJobs,
    batchQueueActive,
    batchQueuePlaylistView,
    batchDownloadCarousel,
    batchIsHeldOnly,
    batchQueueSize,
    toggleBatchQueueJobAudio,
    isBatchQueueJobDuplicate,
  };
}
