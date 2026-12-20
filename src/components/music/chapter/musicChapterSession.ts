import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { noteMusicVisit, setMusicChapter, useStarterProgress } from "@/lib/starterProgress";
import { chapterVisible } from "./musicChapterLogic";

/** Per-launch chapter state: Explore was opened, the panel is on screen, the first-listen flourish is playing. */
export const useChapterSession = keepAcrossHmr(import.meta.hot, () => create<{ explored: boolean; open: boolean; finishing: boolean }>(() => ({
  explored: false,
  open: false,
  finishing: false,
})));

/** While the panel is up it owns the first-listen mark, so the quest watcher does not end it before its flourish. */
export function chapterOwnsFirstListen(): boolean {
  return useChapterSession.getState().open;
}

let visitCounted = false;

// Music mounts once and stays mounted behind the default shell, so entering Music is a navMode change, not a mount.
useRuforgeStore.subscribe((s, prev) => {
  if (s.musicView === "explore" && prev.musicView !== "explore") useChapterSession.setState({ explored: true });
  if (s.navMode === "music" && prev.navMode !== "music") {
    visitCounted = true;
    noteMusicVisit();
  }
});

/**
 * Counts the visit for an app that launched straight into Music, where no navMode change ever fires.
 * Deferred a tick so the session start has written its counters first.
 */
export function countLaunchMusicVisit(): void {
  if (visitCounted || useRuforgeStore.getState().navMode !== "music") return;
  visitCounted = true;
  window.setTimeout(noteMusicVisit, 0);
}

export function finishChapter(): void {
  useChapterSession.setState({ finishing: false });
  setMusicChapter("done");
}

export function useChapterVisible(hasHistory: boolean): boolean {
  const chapter = useStarterProgress((s) => s.musicChapter);
  const played = useStarterProgress((s) => s.done["music-listen"] !== undefined);
  const finishing = useChapterSession((s) => s.finishing);
  return chapterVisible({ chapter, hasPlayed: played || hasHistory, finishing });
}
