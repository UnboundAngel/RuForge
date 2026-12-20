import type { MusicChapterState } from "@/lib/starterProgress";

export type StopState = "done" | "current" | "todo";

/** Find something, Save it, Play it here. A saved song also proves the first two, so upgraders start pre-checked. */
export function chapterStops(input: { trackCount: number; explored: boolean; listened: boolean }): StopState[] {
  const hasSongs = input.trackCount > 0;
  const flags = [input.explored || hasSongs, hasSongs, input.listened];
  const firstOpen = flags.indexOf(false);
  return flags.map((done, i) => (done ? "done" : i === firstOpen ? "current" : "todo"));
}

/** The panel shows until the first listen, and stays through the finishing flourish. */
export function chapterVisible(input: {
  chapter: MusicChapterState;
  hasPlayed: boolean;
  finishing: boolean;
}): boolean {
  return input.finishing || (input.chapter === "new" && !input.hasPlayed);
}
