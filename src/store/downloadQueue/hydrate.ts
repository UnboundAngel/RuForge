import type { StoreApi } from "zustand";
import {
  fetchVideoInfoForQueueHydration,
  videoInfoFetchInflightKey,
} from "../../downloadVideoInfoFetch";
import { downloadQueueHydrationPool } from "../../downloadQueueHydrationPool";
import {
  downloadJobMediaNeedsHydration,
  videoInfoToDownloadJobSnapshot,
  type DownloadJobMediaSnapshot,
} from "../../downloadQueue";
import { persistDownloadJobs } from "../../downloadQueuePersist";
import {
  ytdlpFormatForDownloadJob,
  ytdlpVideoFormatForMetadata,
} from "../../downloadFormat";
import {
  mergeVideoInfoFileSizes,
  snapshotWithResolvedFileSize,
} from "../../downloadJobFileSizes";
import {
  commitDownloadJobMetadataCache,
  downloadJobMetadataCacheKey,
  peekDownloadJobMetadataCache,
} from "../../downloadQueueMetadataCache";
import type { RuforgeStore } from "../ruforgeStoreTypes";
import { syncStorageFlags } from "./storageGate";

/** Coalesce `persistDownloadJobs` when many hydrates finish back-to-back (e.g. startup sweep). */
const DOWNLOAD_JOB_HYDRATE_PERSIST_DEBOUNCE_MS = 75;
let hydratePersistTimeout: ReturnType<typeof setTimeout> | null = null;

function schedulePersistAfterDownloadJobHydrate(get: () => RuforgeStore): void {
  if (hydratePersistTimeout !== null) {
    clearTimeout(hydratePersistTimeout);
  }
  hydratePersistTimeout = setTimeout(() => {
    hydratePersistTimeout = null;
    persistDownloadJobs(get().downloadJobs);
  }, DOWNLOAD_JOB_HYDRATE_PERSIST_DEBOUNCE_MS);
}

export async function hydrateDownloadJobMetadata(
  get: () => RuforgeStore,
  set: StoreApi<RuforgeStore>["setState"],
  jobId: string,
  url: string,
  opts?: { failJobOnError?: boolean },
): Promise<void> {
  const seed = get().downloadJobs.find((j) => j.id === jobId);
  if (!seed || !downloadJobMediaNeedsHydration(seed.metadata)) return;
  const applySnapshot = (snapshot: DownloadJobMediaSnapshot) => {
    set((s) => {
      const cur = s.downloadJobs.find((j) => j.id === jobId);
      if (!cur) return {};
      return {
        downloadJobs: s.downloadJobs.map((j) =>
          j.id === jobId
            ? {
                ...j,
                metadata: snapshot,
                title: j.title?.trim() ? j.title : snapshot.title,
              }
            : j,
        ),
      };
    });
    schedulePersistAfterDownloadJobHydrate(get);
    // Size estimates usually land here, after the row was queued.
    syncStorageFlags(get, set);
  };

  const urlTrim = url.trim();
  const audioOnly = seed.options.audioOnly === true;
  try {
    const seedJob = get().downloadJobs.find((j) => j.id === jobId);
    const format = ytdlpFormatForDownloadJob(
      seedJob?.options ?? { audioOnly },
      get().settings,
    );
    const videoFormat = ytdlpVideoFormatForMetadata(
      get().settings.preferredQuality,
      format.includes("bestaudio") ? undefined : format,
    );
    const cacheKey = downloadJobMetadataCacheKey(urlTrim, videoFormat);

    const cached = peekDownloadJobMetadataCache(urlTrim, videoFormat);
    if (cached) {
      applySnapshot(snapshotWithResolvedFileSize(cached, audioOnly));
      return;
    }

    const cookieCtx = {
      browserCookies: seed.options.browserCookies,
      cookieFile: seed.options.cookieFile,
    };
    const inflightKey = videoInfoFetchInflightKey(urlTrim, videoFormat, cookieCtx, true);

    const info = await downloadQueueHydrationPool.run(inflightKey, () =>
      fetchVideoInfoForQueueHydration(urlTrim, videoFormat, audioOnly, cookieCtx),
    );
    const base = videoInfoToDownloadJobSnapshot(info, audioOnly);
    const snap = mergeVideoInfoFileSizes(base, info, audioOnly);
    commitDownloadJobMetadataCache(cacheKey, snap);
    applySnapshot(snapshotWithResolvedFileSize(snap, audioOnly));
  } catch (e) {
    if (opts?.failJobOnError) {
      const error = e instanceof Error ? e.message : String(e);
      set((s) => ({
        downloadJobs: s.downloadJobs.map((j) =>
          j.id === jobId && (j.status === "queued" || j.status === "paused")
            ? { ...j, status: "failed" as const, error, resumeOnStart: false }
            : j,
        ),
      }));
      persistDownloadJobs(get().downloadJobs);
    }
    const cur = get().downloadJobs.find((j) => j.id === jobId);
    if (!cur || !downloadJobMediaNeedsHydration(cur.metadata)) return;
    const fallbackTitle =
      cur.title?.trim() || cur.metadata?.title?.trim() || cur.url.trim() || "Video";
    const snapshot: DownloadJobMediaSnapshot = {
      title: fallbackTitle,
      thumbnail: cur.metadata?.thumbnail ?? "",
      duration: cur.metadata?.duration ?? 0,
      isPlaylist: Boolean(cur.metadata?.isPlaylist),
      playlistItems: cur.metadata?.playlistItems,
      fileSizeBytes: cur.metadata?.fileSizeBytes ?? null,
      fileSizeBytesAudio: cur.metadata?.fileSizeBytesAudio ?? null,
      fileSizeBytesVideo: cur.metadata?.fileSizeBytesVideo ?? null,
      uploader: cur.metadata?.uploader,
      channel: cur.metadata?.channel,
      channelId: cur.metadata?.channelId,
      height: cur.metadata?.height,
    };
    applySnapshot(snapshotWithResolvedFileSize(snapshot, audioOnly));
  }
}
