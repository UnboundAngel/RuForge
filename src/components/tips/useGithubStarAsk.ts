import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  getOnboardingIslandOccupied,
  subscribeOnboardingIslandOccupiedChange,
} from "@/lib/onboardingRadialBridge";
import { openExternalUrl } from "@/lib/openExternal";
import { useRuforgeStore } from "../../store/ruforgeStore";
import type { DownloadJob } from "@/downloadQueue";
import { showTip } from "./tipStore";

const REPO_URL = "https://github.com/UnboundAngel/RuForge";

function completedIds(jobs: DownloadJob[]): Set<string> {
  return new Set(jobs.filter((j) => j.status === "completed").map((j) => j.id));
}

/**
 * Asks once, ever, for a GitHub star after a download finishes in this session. Jobs restored
 * as completed from an earlier session do not count, and the ask waits while `blocked`
 * (What's new, welcome) or while an onboarding tip is actually on screen. A tip still waiting on its
 * trigger is not on screen and must not hold the ask back.
 */
export function useGithubStarAsk(blocked: boolean) {
  const asked = useRuforgeStore((s) => s.settings.githubStarAsked === true);
  const tipOnScreen = useSyncExternalStore(subscribeOnboardingIslandOccupiedChange, getOnboardingIslandOccupied);
  const [due, setDue] = useState(false);

  useEffect(() => {
    if (asked || due) return;
    const known = completedIds(useRuforgeStore.getState().downloadJobs);
    return useRuforgeStore.subscribe((s, prev) => {
      if (s.downloadJobs === prev.downloadJobs) return;
      if (s.downloadJobs.some((j) => j.status === "completed" && !known.has(j.id))) setDue(true);
    });
  }, [asked, due]);

  useEffect(() => {
    if (asked || blocked || tipOnScreen || !due) return;
    showGithubStarTip(() => void useRuforgeStore.getState().updateSetting("githubStarAsked", true));
  }, [asked, blocked, tipOnScreen, due]);
}

const AFTER_DOWNLOAD = "Download done. RuForge is just me building it, so a star on GitHub really helps more people find it.";

/**
 * Debugging previews pass no `onClose`, so answering the preview never marks the real ask as done. The welcome's
 * ending passes the star that flew into the card as `icon`, with its own opening line.
 */
export function showGithubStarTip(onClose?: () => void, ending?: { message: string; icon: ReactNode }) {
  showTip({
    id: "github-star-ask",
    message: ending?.message ?? AFTER_DOWNLOAD,
    emphasis: "a star on GitHub",
    action: { label: "Star on GitHub", run: () => void openExternalUrl(REPO_URL).catch(() => {}) },
    icon: ending?.icon,
    onClose,
  });
}
