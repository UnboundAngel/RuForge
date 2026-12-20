import type { StoreApi } from "zustand";
import { mapEnqueueSourceToEntryPoint, recordActivity } from "../../lib/activityLog";
import {
  createDownloadJobId,
  downloadJobDestinationKey,
  downloadJobMediaNeedsHydration,
  type DownloadEnqueueSource,
  type DownloadJob,
  type DownloadJobApproval,
  type DownloadJobMediaSnapshot,
  type DownloadJobOptions,
} from "../../downloadQueue";
import { collapseDownloadJobsByUrl, persistDownloadJobs } from "../../downloadQueuePersist";
import { snapshotWithResolvedFileSize } from "../../downloadJobFileSizes";
import { addPendingGameTag } from "@games";
import { extractYouTubeVideoId, youtubeUrlsMatch } from "../../youtubeUrl";
import type { RuforgeStore } from "../ruforgeStoreTypes";
import { ensureEntriesForDuplicateCheck, shouldAutoSkipLibraryDuplicate } from "./duplicateSkip";
import { heroEnqueueUiPatch } from "./heroSync";
import { hydrateDownloadJobMetadata } from "./hydrate";
import { gateStorageAfterEnqueue } from "./storageGate";

export type EnqueueDownloadMeta = {
  snapshot?: DownloadJobMediaSnapshot;
  title?: string;
  approval?: DownloadJobApproval;
  /** Mirror URL into hero bar in the same store update (explorer add). */
  mirrorHeroUrl?: boolean;
  heroUrlSourceHint?: "explorer";
  enqueueSource?: DownloadEnqueueSource;
  devSimulateDownload?: boolean;
};

export function enqueueDownloadJob(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
  url: string,
  options: DownloadJobOptions,
  meta?: EnqueueDownloadMeta,
): string {
  get().restoreDownloadQueueFromSessionIfEmpty();
  const urlTrim = url.trim();
  const scope = get().explorerGameScope;
  if (meta?.enqueueSource === "explorerAdd" && scope && get().settings.games.some((g) => g.id === scope.gameId)) {
    const videoId = extractYouTubeVideoId(urlTrim);
    if (videoId) addPendingGameTag(videoId, scope.gameId);
  }
  const approval: DownloadJobApproval = meta?.approval ?? "auto";
  const snapshot =
    meta?.snapshot ??
    (meta?.title?.trim()
      ? ({
          title: meta.title.trim(),
          thumbnail: "",
          duration: 0,
          isPlaylist: false,
        } satisfies DownloadJobMediaSnapshot)
      : null);

  const destination = downloadJobDestinationKey(options);
  const live = get().downloadJobs.filter(
    (j) =>
      youtubeUrlsMatch(j.url, urlTrim) &&
      (j.status === "queued" ||
        j.status === "paused" ||
        j.status === "downloading"),
  );
  // A single is already covered by any live job for the URL; a playlist track needs its own folder's job.
  const existing =
    live.find((j) => downloadJobDestinationKey(j.options) === destination) ??
    (destination === "" ? live[0] : undefined);
  if (existing) {
    if (
      existing.status === "downloading" ||
      downloadJobDestinationKey(existing.options) !== destination
    ) {
      return existing.id;
    }
    set((s) => {
      let downloadJobs = s.downloadJobs.map((j) => {
        if (j.id !== existing.id) return j;
        const audioOnly = j.options.audioOnly === true;
        const metadata = snapshot
          ? snapshotWithResolvedFileSize(snapshot, audioOnly)
          : j.metadata
            ? snapshotWithResolvedFileSize(j.metadata, audioOnly)
            : j.metadata;
        return {
          ...j,
          title: meta?.title?.trim() ? meta.title : j.title,
          metadata,
          approval:
            j.status === "paused"
              ? j.approval
              : approval === "held"
                ? ("held" as const)
                : approval,
          error: null,
          ...(meta?.enqueueSource ? { enqueueSource: meta.enqueueSource } : {}),
          ...(meta?.devSimulateDownload ? { devSimulateDownload: true } : {}),
        };
      });
      downloadJobs = collapseDownloadJobsByUrl(downloadJobs);
      persistDownloadJobs(downloadJobs);
      return {
        downloadJobs,
        ...heroEnqueueUiPatch(meta, urlTrim, downloadJobs),
      };
    });
    const merged = get().downloadJobs.find((j) => j.id === existing.id);
    if (merged && downloadJobMediaNeedsHydration(merged.metadata)) {
      void hydrateDownloadJobMetadata(get, set, existing.id, urlTrim);
    }
    gateStorageAfterEnqueue(get, set);
    return existing.id;
  }

  const id = createDownloadJobId();
  const job: DownloadJob = {
    id,
    url: urlTrim,
    title: snapshot?.title ?? meta?.title,
    metadata: snapshot,
    status: "queued",
    approval,
    progress: null,
    error: null,
    options,
    createdAt: Date.now(),
    resumeOnStart: false,
    ...(meta?.enqueueSource ? { enqueueSource: meta.enqueueSource } : {}),
    ...(meta?.devSimulateDownload ? { devSimulateDownload: true } : {}),
  };
  recordActivity({
    kind: "download_queued",
    entryPoint: mapEnqueueSourceToEntryPoint(meta?.enqueueSource),
  });
  set((s) => {
    const downloadJobs = collapseDownloadJobsByUrl([...s.downloadJobs, job]);
    persistDownloadJobs(downloadJobs);
    return {
      downloadJobs,
      ...heroEnqueueUiPatch(meta, urlTrim, downloadJobs),
    };
  });
  const kept = get().downloadJobs.find(
    (j) =>
      youtubeUrlsMatch(j.url, urlTrim) &&
      downloadJobDestinationKey(j.options) === destination &&
      j.status !== "failed",
  );
  const keptId = kept?.id ?? id;
  if (kept && downloadJobMediaNeedsHydration(kept.metadata)) {
    void hydrateDownloadJobMetadata(get, set, keptId, urlTrim);
  }
  if (get().settings.skipDuplicatesAutomatically) {
    void (async () => {
      await ensureEntriesForDuplicateCheck(get);
      if (shouldAutoSkipLibraryDuplicate(get, urlTrim)) {
        get().skipDownloadJobAsLibraryDuplicate(keptId);
      }
    })();
  }
  gateStorageAfterEnqueue(get, set);
  return keptId;
}
