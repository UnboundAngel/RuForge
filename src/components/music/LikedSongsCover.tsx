import { useMemo, useState, type ReactNode } from "react";
import likedSongsCoverArt from "@/assets/liked-songs-cover.svg";
import { localImageSrc } from "@/lib/localImageSrc";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import { albumKeyFromFile } from "./musicShelfDedup";
import { musicCollectionDragProps } from "./add-songs/musicCollectionDrag";

export function collectLikedCoverPaths(files: MediaFile[], max = 4): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    const cover = bestCoverPath(f);
    if (!cover) continue;
    // Each downloaded track carries its own copy of the album art, so one album is one tile.
    const album = albumKeyFromFile(f);
    const key = album ? `album:${album}` : cover;
    if (seen.has(key)) continue;
    seen.add(key);
    paths.push(cover);
    if (paths.length >= max) break;
  }
  return paths;
}

type CoverProps = {
  files: MediaFile[];
  className?: string;
  /** Shown on a plain tile when no track has art; without it, the Liked Songs art. */
  emptyIcon?: ReactNode;
  radius?: string;
  /** Rendered at 128 px or less: use cached thumbnails. */
  thumb?: boolean;
};

/** Up to four distinct album arts from the tracks; one art when there are fewer. */
export function TrackMosaicCover({
  files,
  className,
  emptyIcon,
  radius = "var(--music-card-radius, 14px)",
  thumb,
}: CoverProps) {
  const [broken, setBroken] = useState<ReadonlySet<string>>(() => new Set());
  // Ask for spares so a cover file that fails to load is replaced instead of leaving a hole.
  const candidates = useMemo(() => collectLikedCoverPaths(files, 8), [files]);
  const covers = candidates.filter((p) => !broken.has(p));
  const src = (path: string) => localImageSrc(path, { thumb });
  const onError = (path: string) => () => setBroken((prev) => new Set(prev).add(path));

  if (covers.length === 0 && emptyIcon) {
    return (
      <div
        className={cn("flex items-center justify-center bg-[#282828]", className)}
        style={{ borderRadius: radius }}
      >
        {emptyIcon}
      </div>
    );
  }

  if (covers.length === 0) return <LikedSongsCover className={className} radius={radius} />;

  // Like Spotify: a mosaic needs four distinct arts, anything less is the first art alone.
  if (covers.length < 4) {
    return (
      <img
        key={covers[0]}
        src={src(covers[0]!)}
        alt=""
        onError={onError(covers[0]!)}
        className={cn("object-cover", className)}
        style={{ borderRadius: radius }}
      />
    );
  }

  return (
    <div
      className={cn("grid grid-cols-2 grid-rows-2 overflow-hidden", className)}
      style={{ borderRadius: radius }}
    >
      {covers.slice(0, 4).map((path) => (
        <img key={path} src={src(path)} alt="" onError={onError(path)} className="w-full h-full object-cover" />
      ))}
    </div>
  );
}

/** Liked Songs always wears its own art, like Spotify, never its tracks' covers. */
export function LikedSongsCover({
  className,
  radius = "var(--music-card-radius, 14px)",
}: {
  className?: string;
  radius?: string;
}) {
  return (
    <img
      src={likedSongsCoverArt}
      alt=""
      draggable={false}
      className={cn("object-cover", className)}
      style={{ borderRadius: radius }}
    />
  );
}

type CardProps = {
  files: MediaFile[];
  onClick: () => void;
};

export function LikedSongsCard({ files, onClick }: CardProps) {
  return (
    <button
      type="button"
      {...musicCollectionDragProps({ kind: "playlist", title: "Liked Songs", tracks: files })}
      onClick={onClick}
      className="group/card flex w-full min-w-0 items-center gap-4 sm:gap-5 rounded-2xl px-3 py-3 sm:px-4 sm:py-3.5 text-left transition-[filter,transform] duration-200 hover:brightness-110 active:scale-[0.995]"
      style={{
        background: "linear-gradient(90deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0.04) 55%, rgba(255,255,255,0.02) 100%)",
      }}
    >
      <div className="relative w-24 h-24 sm:w-28 sm:h-28 md:w-32 md:h-32 shrink-0 overflow-hidden rounded-xl transition-transform duration-200 group-hover/card:scale-[1.03]">
        <LikedSongsCover className="w-full h-full" />
        <div className="absolute inset-0 bg-black/45 flex items-center justify-center opacity-0 group-hover/card:opacity-100 transition-opacity duration-300">
          <div
            className="w-11 h-11 rounded-full flex items-center justify-center"
            style={{ background: "var(--music-accent)" }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="white">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      </div>
      <div className="min-w-0 flex-1 flex flex-col gap-1 pr-1">
        <div
          className="text-base sm:text-lg font-bold leading-tight group-hover/card:text-[var(--music-accent)] transition-colors"
          style={{ color: "var(--music-text-primary)" }}
        >
          Liked Songs
        </div>
        <div className="text-sm leading-snug" style={{ color: "var(--music-text-secondary)" }}>
          {files.length} {files.length === 1 ? "song" : "songs"}
        </div>
      </div>
    </button>
  );
}
