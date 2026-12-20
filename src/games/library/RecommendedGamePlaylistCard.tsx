import { ListPlus } from "lucide-react";
import type { MediaFile } from "@/types";
import type { GameRecord } from "../lib/games";
import { storeRefFor, useGameDetails } from "../lib/gameInfo";
import { GameCover } from "../components/GameArt";
import { PlaylistCard } from "@/components/library/PlaylistCard";
import { CARD_MARK } from "@/components/library/cardMark";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { MetaParts } from "@/components/library/VideoByline";

type Props = {
  game: GameRecord;
  icon: string | null;
  /** Newest tagged video; drives the playlist-style cover. */
  newest: MediaFile;
  countLabel: string;
  onAdd: () => void;
};

/** Recommended game playlist in the universal card: game icon as the mark, genre and studio as the meta, Add as the action. */
export function RecommendedGamePlaylistCard({ game, icon, newest, countLabel, onAdd }: Props) {
  const store = storeRefFor(game.id, {
    steamAppId: game.steamAppId,
    xboxProductId: game.xboxProductId,
  });
  const { details } = useGameDetails(game.id, store);
  const thumb = newest.thumbnailPath || newest.ruforgePosterPath || null;
  const genres = details?.genres.slice(0, 2).join(", ") ?? "";
  const studio = details?.developers[0] || details?.publishers[0] || "";

  return (
    <PlaylistCard
      cover={thumb}
      count={countLabel}
      mark={
        <div className={`${CARD_MARK} rounded-xl`}>
          <GameCover gameId={game.id} name={game.name} store={store} icon={icon} className="aspect-square w-full [--rf-art-r:12px]" />
        </div>
      }
      title={<HoverMarqueeText text={game.name} />}
      meta={<MetaParts parts={[genres, studio]} />}
      action={{
        label: "Add",
        ariaLabel: `Add ${game.name} to playlists`,
        icon: <ListPlus size={13} strokeWidth={2.5} aria-hidden />,
        onClick: onAdd,
      }}
    />
  );
}
