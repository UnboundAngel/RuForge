import { Disc3, Play } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { TrackMosaicCover } from "../LikedSongsCover";
import type { TopArtistStat } from "../musicListenStats";
import { musicCollectionDragProps } from "../add-songs/musicCollectionDrag";
import { artistTracks, statMetaLine, type MediaLookup } from "./statsLookup";

type ArtistTileProps = {
  rank: number;
  row: TopArtistStat;
  lookup: MediaLookup;
  onOpen?: (artistKey: string) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  menuOpen?: boolean;
};

export function ArtistTile({ rank, row, lookup, onOpen, onContextMenu, menuOpen }: ArtistTileProps) {
  const tracks = artistTracks(row.artistKey, lookup);

  return (
    <button
      type="button" {...musicCollectionDragProps({ kind: "artist", title: row.display, tracks })}
      onClick={() => onOpen?.(row.artistKey)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e);
      }}
      disabled={!onOpen}
      className={cn(
        "group/artist shrink-0 flex flex-col items-center gap-3 w-[6rem] sm:w-[6.75rem] text-center",
        onOpen && "cursor-pointer active:scale-[0.98] transition-transform duration-200",
        !onOpen && "cursor-default",
        menuOpen && "ring-1 ring-white/20 rounded-2xl",
      )}
    >
      <div data-squish-cover className="relative w-[5rem] h-[5rem] sm:w-[5.25rem] sm:h-[5.25rem] rounded-full overflow-hidden transition-transform duration-200 group-hover/artist:scale-105">
        {tracks.length > 0 ? (
          <TrackMosaicCover files={tracks} className="w-full h-full" />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
          >
            <Disc3 size={24} />
          </div>
        )}
        {onOpen && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-150 group-hover/artist:opacity-100">
            <Play size={14} className="text-white" aria-hidden />
          </div>
        )}
      </div>
      <div className="min-w-0 w-full px-0.5">
        <p className="text-[11px] font-bold tabular-nums mb-0.5" style={{ color: rank <= 3 ? "var(--music-accent)" : "var(--music-text-muted)" }}>
          #{rank}
        </p>
        <p className="text-xs font-semibold truncate leading-tight" style={{ color: "var(--music-text-primary)" }}>
          {row.display}
        </p>
        <p className="text-[10px] mt-0.5 truncate" style={{ color: "var(--music-text-muted)" }}>
          {statMetaLine(row.listenTimeSec, row.playCount)}
        </p>
      </div>
    </button>
  );
}
