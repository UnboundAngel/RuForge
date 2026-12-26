import { Disc3 } from "@/components/icons/blade/icons";
import { cn } from "@/lib/utils";
import { TrackMosaicCover } from "../LikedSongsCover";
import { formatListenDuration, type TopArtistStat } from "../musicListenStats";
import { musicCollectionDragProps } from "../add-songs/musicCollectionDrag";
import { artistTracks, type MediaLookup } from "../stats/statsLookup";

type SpotlightArtistProps = {
  row: TopArtistStat;
  lookup: MediaLookup;
  onOpen: (key: string) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  menuOpen?: boolean;
};

export function SpotlightArtist({ row, lookup, onOpen, onContextMenu, menuOpen }: SpotlightArtistProps) {
  const tracks = artistTracks(row.artistKey, lookup);

  return (
    <button
      type="button" {...musicCollectionDragProps({ kind: "artist", title: row.display, tracks })}
      onClick={() => onOpen(row.artistKey)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e);
      }}
      className={cn(
        "group/spot flex flex-col items-center gap-3 shrink-0 w-[8.5rem] sm:w-[9.5rem] text-center cursor-pointer active:scale-[0.98] transition-transform duration-200",
        menuOpen && "ring-1 ring-white/20 rounded-2xl",
      )}
    >
      <div className="flex items-center justify-center overflow-visible h-[5.25rem] sm:h-[5.75rem]">
        <div
          data-squish-cover
          className="relative w-[5.25rem] h-[5.25rem] sm:w-[5.75rem] sm:h-[5.75rem] rounded-full overflow-hidden transition-transform duration-150 ease-out will-change-transform"
        >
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
        </div>
      </div>
      <div className="min-w-0 w-full px-0.5">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: "var(--music-accent)" }}>
          Top artist
        </p>
        <p className="text-xs font-semibold truncate" style={{ color: "var(--music-text-primary)" }}>
          {row.display}
        </p>
        <p className="text-[11px] truncate mt-0.5" style={{ color: "var(--music-text-muted)" }}>
          {formatListenDuration(row.listenTimeSec)}, {row.playCount} plays
        </p>
      </div>
    </button>
  );
}
