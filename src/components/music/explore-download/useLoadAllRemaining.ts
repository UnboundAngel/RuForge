import { useCallback, type Dispatch, type SetStateAction } from "react";
import type { MusicTrackInfo } from "@/lib/musicExploreTracks";
import { MUSIC_EXPLORE_MAX_PLAYLIST_PAGES_PER_ACTION } from "@/lib/ytdlpPageFetchThrottle";
import { setCachedMusicExplorePlaylist } from "@/lib/musicExplorePlaylistCache";
import { invokePlaylistItemsPage } from "./playlistFetch";
import type { Phase } from "./panelTypes";

export function useLoadAllRemaining(
  phase: Phase,
  setPhase: Dispatch<SetStateAction<Phase>>,
  browserContext: string | null | undefined,
  cookieFile: string | null | undefined,
) {
  return useCallback(async () => {
    if (phase.kind !== "playlist" || phase.loadingMore) return;
    const { playlistUrl, playlistTitle, fetchedCount, total: startTotal } = phase;
    setPhase((p) => p.kind === "playlist" ? { ...p, loadingMore: true } : p);
    try {
      // Use fetchedCount (not items.length) as the starting offset so that items
      // already downloaded and removed from the UI don't cause position gaps on the backend.
      const newItems: MusicTrackInfo[] = [];
      let hasMore = true;
      let total = startTotal;
      let pagesFetched = 0;
      while (hasMore && pagesFetched < MUSIC_EXPLORE_MAX_PLAYLIST_PAGES_PER_ACTION) {
        const page = await invokePlaylistItemsPage(
          playlistUrl,
          fetchedCount + newItems.length,
          100,
          browserContext ?? null,
          cookieFile ?? null,
        );
        pagesFetched += 1;
        newItems.push(...page.items);
        hasMore = page.hasMore;
        total = page.total ?? total;
        if (page.items.length === 0) break;
      }
      const allFetched = fetchedCount + newItems.length;
      setPhase((p) => {
        if (p.kind !== "playlist") return p;
        const allItems = [...p.items, ...newItems];
        // Write cache inside the functional update so p.items is always current
        setCachedMusicExplorePlaylist(playlistUrl, {
          playlistTitle,
          playlistUrl,
          items: allItems,
          hasMore: false,
          total,
        });
        return {
          ...p,
          items: allItems,
          fetchedCount: allFetched,
          visibleCount: allItems.length,
          hasMore: false,
          total,
          loadingMore: false,
        };
      });
    } catch {
      setPhase((p) => p.kind === "playlist" ? { ...p, loadingMore: false } : p);
    }
  }, [phase, setPhase, browserContext, cookieFile]);
}
