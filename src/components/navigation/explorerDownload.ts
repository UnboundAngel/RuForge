import { invoke } from "@tauri-apps/api/core";
import { applyHeroUrl } from "@/components/downloader/applyHeroUrl";
import { buildDownloadJobOptions, resolveDownloadOutputDir, type DownloadJob } from "@/downloadQueue";
import { STORAGE_FULL_NOTIFY } from "@/lib/storageBlocks";
import { recordStorageFullRefusal } from "@/notifications/sources/downloadItems";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { deliverUserNotification } from "@/systemNotify";
import { youtubeUrlsMatch } from "@/youtubeUrl";

/** The page the Explorer shows right now; in-page navigation can run ahead of `lastExplorerUrl`. */
export async function readLiveExplorerUrl(): Promise<string> {
  const st = useRuforgeStore.getState();
  try {
    const url = await invoke<string>("get_embedded_explorer_webview_url");
    st.setLastExplorerUrl(url);
    return url;
  } catch {
    return st.lastExplorerUrl;
  }
}

export function pickActiveExplorerJob(jobs: DownloadJob[], watchUrl: string): DownloadJob | undefined {
  return jobs.find(
    (j) =>
      youtubeUrlsMatch(j.url, watchUrl) &&
      (j.status === "queued" || j.status === "paused" || j.status === "downloading"),
  );
}

export function refuseFullStorageDownload(url: string): void {
  void deliverUserNotification(
    { dedupeKey: "storage-full", body: STORAGE_FULL_NOTIFY, kind: "warning" },
    useRuforgeStore.getState().notify,
  );
  recordStorageFullRefusal({ url });
}

/** Queues an Explorer watch page with the downloader's current settings; `start` skips the held step. */
export function enqueueExplorerWatch(watchUrl: string, start: boolean): void {
  const s = useRuforgeStore.getState();
  const dir = resolveDownloadOutputDir(s.saveToInternal, s.outputDir, s.internalVault);
  s.enqueueDownload(watchUrl, buildDownloadJobOptions(s.settings, dir, "replace"), {
    approval: start ? "auto" : "held",
    mirrorHeroUrl: !start,
    heroUrlSourceHint: start ? undefined : "explorer",
    enqueueSource: "explorerAdd",
  });
  if (start) s.pumpDownloadQueue();
}

/** Opens the downloader on a link so its own preview handles playlists and duplicate choices. */
export function openInDownloader(url: string): void {
  applyHeroUrl(url, "explorer");
  useRuforgeStore.getState().setActiveTab("downloader");
}
