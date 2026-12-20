import { useCallback, type Dispatch, type SetStateAction } from "react";
import { youtubeUrlsMatch } from "@/youtubeUrl";
import type { MusicPlaylistPage } from "@/lib/musicExploreTracks";
import type { MusicExploreHarvestedTracklist } from "@/lib/musicExploreTracklistHarvest";
import {
  mergePlaylistSidecarMetadata,
  sidecarMetadataFromHarvest,
  sidecarMetadataFromPlaylistPage,
} from "@/lib/playlistDownloadSidecar";
import {
  patchCachedMusicExplorePlaylistItems,
  setCachedMusicExplorePlaylist,
} from "@/lib/musicExplorePlaylistCache";
import type { Phase } from "./panelTypes";

export function usePlaylistPhaseActions(
  setPhase: Dispatch<SetStateAction<Phase>>,
  setSelected: Dispatch<SetStateAction<Set<string>>>,
  harvestedTracklist: MusicExploreHarvestedTracklist | null,
) {
  const removeCompletedFromPlaylist = useCallback((completedUrls: string[]) => {
    if (completedUrls.length === 0) return;
    setPhase((p) => {
      if (p.kind !== "playlist") return p;
      const items = p.items.filter(
        (t) => !completedUrls.some((u) => youtubeUrlsMatch(t.url, u)),
      );
      patchCachedMusicExplorePlaylistItems(
        p.playlistUrl,
        items,
        p.hasMore,
        p.total,
      );
      return {
        ...p,
        items,
        visibleCount: Math.min(p.visibleCount, items.length),
      };
    });
    setSelected((prev) => {
      const next = new Set(prev);
      for (const url of completedUrls) {
        for (const k of prev) {
          if (k === url || youtubeUrlsMatch(k, url)) next.delete(k);
        }
      }
      return next;
    });
  }, [setPhase, setSelected]);

  const applyPlaylistPhase = useCallback((
    playlistTitle: string,
    playlistUrl: string,
    page: MusicPlaylistPage,
    fromCache = false,
  ) => {
    const sidecarMetadata = mergePlaylistSidecarMetadata(
      sidecarMetadataFromHarvest(playlistUrl, harvestedTracklist),
      sidecarMetadataFromPlaylistPage(page, playlistUrl),
    );
    const entry = {
      playlistTitle,
      playlistUrl,
      items: page.items,
      hasMore: page.hasMore,
      total: page.total,
    };
    if (!fromCache) {
      setCachedMusicExplorePlaylist(playlistUrl, entry);
    }
    setPhase({
      kind: "playlist",
      playlistTitle,
      playlistUrl,
      items: page.items,
      fetchedCount: page.items.length,
      visibleCount: page.items.length,
      hasMore: page.hasMore,
      total: page.total,
      loadingMore: false,
      sidecarMetadata,
    });
  }, [harvestedTracklist, setPhase]);

  return { removeCompletedFromPlaylist, applyPlaylistPhase };
}
