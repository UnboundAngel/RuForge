import { useState } from "react";
import { Play } from "@/components/icons/blade/icons";
import { localThumbSrc } from "@/lib/localImageSrc";
import { useImageFallback } from "@/components/ui/useImageFallback";
import { HoverMarqueeText } from "../HoverMarqueeText";
import { MusicMissingCover } from "../MusicMissingCover";

type AlbumRowProps = {
  album: string;
  artist: string;
  covers: string[];
  trackCount: number;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
};

export function AlbumRow({ album, artist, covers, trackCount, onClick, onContextMenu }: AlbumRowProps) {
  const { src: coverSrc, onError: handleCoverError } = useImageFallback(covers, { local: true });
  const [hovered, setHovered] = useState(false);

  const meta =
    artist
      ? `${artist} · ${trackCount} ${trackCount === 1 ? "song" : "songs"}`
      : `${trackCount} ${trackCount === 1 ? "song" : "songs"}`;

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
      className="group/album flex flex-col gap-2.5 p-2 rounded-xl w-full min-w-0 text-left transition-colors hover:bg-white/[0.04]"
    >
      <div
        className="relative w-full aspect-square shrink-0 overflow-hidden bg-stone-950"
        style={{ borderRadius: "var(--music-card-radius)" }}
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            onError={handleCoverError}
            className="w-full h-full object-cover transition-transform duration-300 group-hover/album:scale-[1.03]"
          />
        ) : (
          <MusicMissingCover className="w-full h-full" />
        )}
        <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/album:opacity-100 transition-opacity duration-200">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center"
            style={{ background: "var(--music-accent)" }}
          >
            <Play size={18} className="text-white ml-0.5" />
          </div>
        </div>
      </div>
      <div className="min-w-0 px-0.5 flex flex-col gap-0.5">
        <HoverMarqueeText
          text={album}
          active={hovered}
          layoutKey={`${album}:${artist}:lib-album`}
          className="text-sm font-bold leading-tight text-[var(--music-text-primary)]"
        />
        <div className="text-xs truncate leading-snug" style={{ color: "var(--music-text-secondary)" }}>
          {meta}
        </div>
      </div>
    </button>
  );
}

type ArtistRowProps = {
  artist: string;
  trackCount: number;
  cover: string | null;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
};

export function ArtistRow({ artist, trackCount, cover, onClick, onContextMenu }: ArtistRowProps) {
  const coverSrc = cover ? localThumbSrc(cover) : null;

  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
      className="group/artist flex items-center gap-4 px-3 py-3 rounded-lg w-full min-w-0 text-left transition-colors"
      onMouseEnter={(e) => (e.currentTarget.style.background = "var(--music-surface-raised)")}
      onMouseLeave={(e) => (e.currentTarget.style.background = "")}
    >
      <div
        className="w-14 h-14 rounded-full shrink-0 overflow-hidden flex items-center justify-center text-lg font-bold"
        style={{ background: "var(--music-surface-raised)", color: "var(--music-text-secondary)" }}
      >
        {coverSrc ? (
          <img src={coverSrc} alt="" className="w-full h-full object-cover" />
        ) : (
          <MusicMissingCover className="w-full h-full" />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="text-sm font-bold truncate" style={{ color: "var(--music-text-primary)" }}>{artist}</div>
        <div className="text-xs mt-0.5" style={{ color: "var(--music-text-secondary)" }}>
          {trackCount} {trackCount === 1 ? "song" : "songs"}
        </div>
      </div>
    </button>
  );
}
