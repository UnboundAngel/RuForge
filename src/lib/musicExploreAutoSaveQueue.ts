import { findLibraryDuplicate } from "@/duplicateDownload";
import {
  buildDownloadJobOptions,
  patchDownloadJobOptionsForAudio,
  resolveDownloadOutputDir,
} from "@/downloadQueue";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { youtubeThumbnailUrl } from "@/youtubeUrl";
import type { MusicExploreAutoSaveQueue } from "./musicExploreAutoSave";

/** The store side of auto-save: one job per video (audio for Music), nothing else released. */
export function musicExploreAutoSaveQueue(
  videoId: string,
  title?: string | null,
  audioOnly = true,
): MusicExploreAutoSaveQueue {
  return {
    jobs: () => useRuforgeStore.getState().downloadJobs,
    inLibrary: (url) => findLibraryDuplicate(url, useRuforgeStore.getState().entries) != null,
    enqueue: (url) => {
      const s = useRuforgeStore.getState();
      const dir = resolveDownloadOutputDir(s.saveToInternal, s.outputDir, s.internalVault);
      const base = buildDownloadJobOptions(s.settings, dir);
      const opts = audioOnly ? patchDownloadJobOptionsForAudio(base, true, s.settings) : base;
      s.enqueueDownload(url, opts, {
        title: title ?? undefined,
        approval: "auto",
        snapshot: {
          title: title?.trim() || videoId,
          thumbnail: youtubeThumbnailUrl(videoId),
          duration: 0,
          isPlaylist: false,
        },
      });
      s.pumpDownloadQueue();
    },
  };
}
