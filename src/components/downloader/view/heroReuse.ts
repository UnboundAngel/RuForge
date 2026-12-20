import {
  downloadJobMediaNeedsHydration,
  type DownloadJob,
  type DownloadJobMediaSnapshot,
} from "../../../downloadQueue";
import { useRuforgeStore } from "../../../store/ruforgeStore";
import { youtubeUrlsMatch } from "../../../youtubeUrl";

function heroReuseEligibleJob(j: DownloadJob): boolean {
  return (
    j.status === "downloading" ||
    j.status === "paused" ||
    (j.status === "queued" &&
      (j.approval === "held" ||
        j.approval === "auto" ||
        j.approval === "pending" ||
        j.approval === "manual"))
  );
}

export function jobsForHeroMetadataReuse(
  memoryJobs: readonly DownloadJob[],
): readonly DownloadJob[] {
  return memoryJobs;
}

export function heroReuseJobSnapshot(
  jobs: readonly DownloadJob[],
  norm: string,
): DownloadJobMediaSnapshot | null {
  for (const j of jobs) {
    if (!youtubeUrlsMatch(j.url, norm)) continue;
    if (!heroReuseEligibleJob(j)) continue;
    if (downloadJobMediaNeedsHydration(j.metadata)) continue;
    return j.metadata ?? null;
  }
  return null;
}

export function heroHasMatchingJobPendingHydration(
  jobs: readonly DownloadJob[],
  norm: string,
): boolean {
  for (const j of jobs) {
    if (!youtubeUrlsMatch(j.url, norm)) continue;
    if (!heroReuseEligibleJob(j)) continue;
    if (downloadJobMediaNeedsHydration(j.metadata)) return true;
  }
  return false;
}

export function skipQueuedJobsForDuplicateHeroUrl(
  norm: string,
  skipDownloadJobAsLibraryDuplicate: (id: string) => void,
): void {
  const st = useRuforgeStore.getState();
  for (const j of st.downloadJobs) {
    if (!youtubeUrlsMatch(j.url, norm)) continue;
    if (j.status !== "queued" && j.status !== "paused") continue;
    skipDownloadJobAsLibraryDuplicate(j.id);
  }
}
