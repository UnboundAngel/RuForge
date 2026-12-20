import { useMemo } from "react";
import { albumGroups, isAudio, isVideo } from "../../library";
import type { CompanionItem } from "../../types";

/** What the side menu shows from the catalog: counts and the recently played items, newest first. */
export function useDrawerFeed(items: CompanionItem[], savedIds: ReadonlySet<string>, recentIds: readonly string[]) {
  const counts = useMemo(() => {
    const audio = items.filter(isAudio);
    return { songs: audio.length, albums: albumGroups(audio).length, videos: items.filter(isVideo).length, saved: savedIds.size };
  }, [items, savedIds]);
  const recent = useMemo(() => {
    const byId = new Map(items.map((i) => [i.id, i]));
    return recentIds.flatMap((id) => byId.get(id) ?? []);
  }, [items, recentIds]);
  return { counts, recent };
}
