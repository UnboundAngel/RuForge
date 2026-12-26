import { localImageSrc } from "@/lib/localImageSrc";
import { Music2 } from "@/components/icons/blade/icons";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import type { ListenStat } from "../musicListenStats";
import { musicTrackDragProps } from "../musicDragImage";
import { coverForStat, resolveStatFile, statMetaLine, type MediaLookup } from "./statsLookup";

type TopTrackCardProps = {
  rank: number;
  row: ListenStat;
  lookup: MediaLookup;
  hero?: boolean;
  onPlay?: (file: MediaFile) => void;
  onOpen?: (path: string) => void;
  onContextMenu?: (e: React.MouseEvent, file: MediaFile) => void;
  menuOpen?: boolean;
};

export function TopTrackCard({ rank, row, lookup, hero, onPlay, onOpen, onContextMenu, menuOpen }: TopTrackCardProps) {
  const file = resolveStatFile(row, lookup);
  const cover = coverForStat(row, lookup);
  const coverSrc = cover ? localImageSrc(cover) : null;
  const artist = row.artist.trim();
  const rankLabel = String(rank).padStart(2, "0");

  const handleClick = () => {
    if (file && onPlay) {
      onPlay(file);
      return;
    }
    if (file && onOpen) onOpen(file.path);
  };

  return (
    <button
      type="button" {...musicTrackDragProps(file)}
      onClick={handleClick}
      onContextMenu={(e) => {
        if (!file || !onContextMenu) return;
        e.preventDefault();
        onContextMenu(e, file);
      }}
      disabled={!file}
      className={cn(
        "group/top shrink-0 text-left flex flex-col gap-3 transition-transform duration-200",
        hero ? "w-[10rem] sm:w-[11.5rem]" : "w-[8rem] sm:w-[9rem]",
        file ? "cursor-pointer active:scale-[0.98]" : "cursor-default opacity-70",
        menuOpen && "ring-1 ring-white/20 rounded-[var(--r-media,18px)]",
      )}
    >
      <div data-squish-cover className="relative aspect-square w-full overflow-hidden rounded-[var(--r-media,18px)] transition-transform duration-150 ease-out">
        {coverSrc ? (
          <img src={coverSrc} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
          >
            <Music2 size={hero ? 36 : 28} />
          </div>
        )}
        <span
          className="absolute left-2 top-2 text-[11px] font-bold tabular-nums tracking-tight px-1.5 py-0.5 rounded-md bg-black/72 backdrop-blur-sm text-white ring-1 ring-white/15 shadow-[0_1px_8px_rgba(0,0,0,0.55)]"
          style={rank === 1 ? { color: "var(--music-accent)" } : undefined}
        >
          {rankLabel}
        </span>
        {file && onPlay && (
          <div className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/75 via-black/35 to-transparent opacity-0 transition-opacity duration-200 group-hover/top:opacity-100 px-2 pb-3">
            <p className="text-[11px] font-semibold tabular-nums text-center leading-snug text-white/90">
              {statMetaLine(row.listenTimeSec, row.playCount)}
            </p>
          </div>
        )}
      </div>
      <div className="min-w-0 px-0.5">
        <p
          className={cn("font-bold truncate leading-tight", hero ? "text-sm" : "text-[13px]")}
          style={{ color: "var(--music-text-primary)" }}
        >
          {row.title || "Unknown"}
        </p>
        {artist ? (
          <p className="text-xs truncate mt-0.5" style={{ color: "var(--music-text-secondary)" }}>
            {artist}
          </p>
        ) : null}
      </div>
    </button>
  );
}
