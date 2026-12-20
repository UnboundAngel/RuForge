import { useMemo, type ReactNode } from "react";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import type { VirtualPlaylistRecord } from "@/virtualPlaylists";
import { recommendedGamePlaylists } from "../lib/gamePlaylist";
import { gameVideos } from "../lib/gamesRoute";
import { useGameIcons } from "../hooks/useGameIcons";
import { RecommendedGamePlaylistCard } from "../library/RecommendedGamePlaylistCard";

export type RecommendedGamePlaylist = ReturnType<typeof recommendedGamePlaylists>[number];

type Props = {
  taggableFiles: MediaFile[];
  virtualPlaylistRecords: VirtualPlaylistRecord[];
  onAdd: (rec: RecommendedGamePlaylist) => void;
  children: (recommendedCards: ReactNode) => ReactNode;
};

/**
 * Supplies game icons to the library and yields the Recommended game cards (or null). The caller
 * owns the shelf, so game and channel suggestions share one Recommended section.
 */
export function RecommendedGamePlaylistsSlot({
  taggableFiles,
  virtualPlaylistRecords,
  onAdd,
  children,
}: Props) {
  const games = useRuforgeStore((s) => s.settings.games);
  const tagIndex = useLibraryTags((s) => s.videos);
  const gameIcons = useGameIcons();
  const recommendedPlaylists = useMemo(() => {
    const groups = games.map((game) => ({
      game,
      videos: gameVideos(taggableFiles, tagIndex, game.id),
    }));
    return recommendedGamePlaylists(groups, virtualPlaylistRecords);
  }, [games, taggableFiles, tagIndex, virtualPlaylistRecords]);

  const recommendedCards =
    recommendedPlaylists.length > 0 ? (
      <>
          {recommendedPlaylists.map((rec) => {
            const countLabel = rec.playlist
              ? `${rec.missing.length} new`
              : `${rec.tagged.length} video${rec.tagged.length === 1 ? "" : "s"}`;
            return (
              <RecommendedGamePlaylistCard
                key={rec.game.id}
                game={rec.game}
                icon={gameIcons[rec.game.id] ?? null}
                newest={rec.newest}
                countLabel={countLabel}
                onAdd={() => onAdd(rec)}
              />
            );
          })}
      </>
    ) : null;

  return children(recommendedCards);
}
