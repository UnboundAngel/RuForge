import { useCallback, useEffect, useState } from "react";
import { buildDownloadJobOptions, patchDownloadJobOptionsForAudio, resolveDownloadOutputDir } from "@/downloadQueue";
import { persistDownloadJobs } from "@/downloadQueuePersist";
import { refuseFullStorageDownload } from "@/components/navigation/explorerDownload";
import { jobDisplayTitle, jobThumbnailUrl } from "@/lib/playlistFlyTargets";
import { markStarterDone } from "@/lib/starterProgress";
import { storageBlocksNewDownloads } from "@/lib/storageBlocks";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { toolsMissing, useToolsInstallStore } from "@/store/toolsInstallStore";
import { extractYouTubeVideoId } from "@/youtubeUrl";
import { deriveDownloadPhase, type TrackedDownload, type WelcomeDownloadPhase } from "./welcomeDownloadPhase";


export type WelcomeDownload = {
  phase: WelcomeDownloadPhase;
  percent: number;
  title: string | null;
  thumbnail: string | null;
  filePath: string | null;
  start: (url: string, audio: boolean) => void;
  retry: () => void;
  reset: () => void;
};

function toolsReadyNow(): boolean {
  const status = useToolsInstallStore.getState().status;
  return status != null && !toolsMissing(status);
}

/** Survives the welcome closing: a job held for the tools starts the moment they land, mounted or not. */
function startWhenToolsReady(jobId: string): void {
  const release = () => {
    const s = useRuforgeStore.getState();
    const downloadJobs = s.downloadJobs.map((j) =>
      j.id === jobId && j.approval === "held" ? { ...j, approval: "auto" as const } : j,
    );
    useRuforgeStore.setState({ downloadJobs });
    persistDownloadJobs(downloadJobs);
    s.pumpDownloadQueue();
  };
  const unsub = useToolsInstallStore.subscribe(() => {
    if (!toolsReadyNow()) return;
    unsub();
    release();
  });
}

function enqueueWelcomeJob(url: string, audio: boolean): TrackedDownload {
  const s = useRuforgeStore.getState();
  if (storageBlocksNewDownloads(s)) {
    refuseFullStorageDownload(url);
    return { url, audio, jobId: null, failed: true };
  }
  const dir = resolveDownloadOutputDir(s.saveToInternal, s.outputDir, s.internalVault);
  const options = patchDownloadJobOptionsForAudio(buildDownloadJobOptions(s.settings, dir, "replace"), audio, s.settings);
  const ready = toolsReadyNow();
  const jobId = s.enqueueDownload(url, options, {
    approval: ready ? "auto" : "held",
    enqueueSource: "heroSingleDownload",
  });
  if (ready) s.pumpDownloadQueue();
  else startWhenToolsReady(jobId);
  return { url, audio, jobId, failed: false };
}

/** The welcome's first download: one tracked job, its phase read straight from the real queue. */
export function useWelcomeDownload(): WelcomeDownload {
  const [tracked, setTracked] = useState<TrackedDownload | null>(null);
  const [meta, setMeta] = useState<{ title: string | null; thumbnail: string | null }>({ title: null, thumbnail: null });
  const jobId = tracked?.jobId ?? null;
  const job = useRuforgeStore((s) => (jobId ? s.downloadJobs.find((j) => j.id === jobId) : undefined));
  const videoId = tracked && !job ? extractYouTubeVideoId(tracked.url) : null;
  const filePath = useRuforgeStore((s) =>
    videoId ? (s.entries.find((e) => e.kind === "media" && e.sourceId === videoId)?.path ?? null) : null,
  );
  const { phase, percent } = deriveDownloadPhase(tracked, job, filePath != null);

  const jobTitle = job ? jobDisplayTitle(job) : null;
  const jobThumb = job ? jobThumbnailUrl(job) : null;
  useEffect(() => {
    if (!jobTitle && !jobThumb) return;
    setMeta((m) => (m.title === jobTitle && m.thumbnail === jobThumb ? m : { title: jobTitle ?? m.title, thumbnail: jobThumb ?? m.thumbnail }));
  }, [jobTitle, jobThumb]);

  useEffect(() => {
    if (phase === "done") markStarterDone("first-download");
  }, [phase]);

  const start = useCallback((url: string, audio: boolean) => {
    setMeta({ title: null, thumbnail: null });
    setTracked(enqueueWelcomeJob(url, audio));
  }, []);
  const retry = useCallback(() => {
    if (tracked) start(tracked.url, tracked.audio);
  }, [tracked, start]);
  const reset = useCallback(() => {
    setTracked(null);
    setMeta({ title: null, thumbnail: null });
  }, []);

  return { phase, percent, title: meta.title, thumbnail: meta.thumbnail, filePath, start, retry, reset };
}
