import { Play } from "lucide-react";
import { localThumbSrc } from "@/lib/localImageSrc";
import type { MediaFile } from "@/types";
import { musicCollectionDragProps } from "./add-songs/musicCollectionDrag";
import { MusicMissingCover } from "./MusicMissingCover";

type Props = {
  artist: string;
  tracks: MediaFile[];
  cover: string | null;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
};

/** Circular artist avatar for home shelves; drags onto Your Library as the whole artist. */
export function MusicArtistPill({ artist, tracks, cover, onClick, onContextMenu }: Props) {
  const coverSrc = cover ? localThumbSrc(cover) : null;
  const trackCount = tracks.length;
  return (
    <button
      type="button"
      {...musicCollectionDragProps({ kind: "artist", title: artist, tracks, cover })}
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
      className="flex flex-col items-center gap-3 p-1.5 rounded-xl text-center shrink-0 w-24 md:w-28 group/artist"
    >
      <div className="relative w-20 h-20 md:w-24 md:h-24 rounded-full shrink-0 transition-transform duration-200 group-hover/artist:scale-105">
        <div data-squish-cover className="relative w-full h-full rounded-full overflow-hidden shadow bg-transparent border border-white/10 transition-transform duration-150 ease-out">
          {coverSrc ? (
            <img
              src={coverSrc}
              alt=""
              className="w-full h-full object-cover"
            />
          ) : (
            <MusicMissingCover className="w-full h-full" />
          )}
          <div className="absolute inset-0 bg-black/35 flex items-center justify-center opacity-0 group-hover/artist:opacity-100 transition-opacity duration-200">
            <Play size={16} className="text-white fill-white" />
          </div>
        </div>
      </div>
      <div className="min-w-0 w-full flex flex-col gap-0.5">
        <div className="text-xs font-bold truncate transition-colors group-hover/artist:text-white" style={{ color: "var(--music-text-primary)" }}>
          {artist}
        </div>
        <div className="text-[10px]" style={{ color: "var(--music-text-muted)" }}>
          {trackCount} song{trackCount !== 1 ? "s" : ""}
        </div>
      </div>
    </button>
  );
}
