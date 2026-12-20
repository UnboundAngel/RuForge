import { MusicMissingCover } from "../MusicMissingCover";
import { useImageFallback } from "@/components/ui/useImageFallback";
import type { MediaFile } from "@/types";
import { musicCollectionDragProps } from "../add-songs/musicCollectionDrag";

// ---- Vinyl album card -------------------------------------------------------

type AlbumCardProps = {
  album: string;
  covers: string[];
  tracks: MediaFile[];
  year?: number | null;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
};

export function AlbumCard({ album, covers, tracks, year, onClick, onContextMenu }: AlbumCardProps) {
  const { src: coverSrc, onError: handleCoverError } = useImageFallback(covers, { local: true });
  const metaLabel = `${tracks.length} ${tracks.length === 1 ? "song" : "songs"}`;

  return (
    <button
      type="button"
      onClick={onClick} {...musicCollectionDragProps({ kind: "album", title: album, tracks, covers })}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
      className="group/album flex min-w-0 flex-col rounded-2xl p-2 text-left transition-colors"
      style={{ background: "var(--music-surface)" }}
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl">
        {coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            onError={handleCoverError}
            className="h-full w-full transition-transform duration-200 group-hover/album:scale-[1.04]"
            style={{ objectFit: "cover" }}
          />
        ) : (
          <MusicMissingCover className="h-full w-full" />
        )}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
          style={{
            background: "linear-gradient(to top, rgba(8,6,6,0.88) 0%, rgba(8,6,6,0.42) 55%, rgba(8,6,6,0) 100%)",
          }}
        />
        {year ? (
          <span
            className="absolute left-2 top-2 rounded-full px-2 py-1 text-[11px] font-semibold"
            style={{ background: "rgba(8,6,6,0.72)", color: "var(--music-text-primary)" }}
          >
            {year}
          </span>
        ) : null}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between">
          <span
            className="rounded-full px-2 py-1 text-[11px] font-medium"
            style={{ background: "rgba(8,6,6,0.76)", color: "var(--music-text-muted)" }}
          >
            {metaLabel}
          </span>
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ background: "var(--music-accent)" }}
            aria-hidden
          />
        </div>
      </div>

      <div className="px-1.5 pb-1 pt-2">
        <div
          className="truncate text-sm font-semibold leading-snug"
          style={{ color: "var(--music-text-primary)" }}
        >
          {album}
        </div>
        <div
          className="mt-0.5 text-[11px] uppercase tracking-widest"
          style={{ color: "var(--music-text-muted)" }}
        >
          Album
        </div>
      </div>
    </button>
  );
}
