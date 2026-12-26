import { localImageSrc } from "@/lib/localImageSrc";
import { Music2, Play } from "@/components/icons/blade/icons";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import { formatListenDuration, type ListenStat } from "../musicListenStats";
import { musicTrackDragProps } from "../musicDragImage";
import { resolveStatFile, type MediaLookup } from "../stats/statsLookup";

type SpotlightTrackProps = {
  row: ListenStat;
  lookup: MediaLookup;
  onPlay: (file: MediaFile) => void;
  onContextMenu?: (e: React.MouseEvent, file: MediaFile) => void;
  menuOpen?: boolean;
};

export function SpotlightTrack({ row, lookup, onPlay, onContextMenu, menuOpen }: SpotlightTrackProps) {
  const file = resolveStatFile(row, lookup);
  const cover = file ? bestCoverPath(file) : null;
  const coverSrc = cover ? localImageSrc(cover) : null;

  return (
    <button
      type="button" {...musicTrackDragProps(file)}
      disabled={!file}
      onClick={() => file && onPlay(file)}
      onContextMenu={(e) => {
        if (!file || !onContextMenu) return;
        e.preventDefault();
        onContextMenu(e, file);
      }}
      className={cn(
        "group/spot flex flex-col gap-3 text-left shrink-0 w-[8.5rem] sm:w-[9.5rem]",
        file && "cursor-pointer active:scale-[0.98] transition-transform duration-200",
        menuOpen && "ring-1 ring-white/20 rounded-[var(--r-media,16px)]",
      )}
    >
      <div className="aspect-square w-full flex items-center justify-center overflow-visible">
        <div
          data-squish-cover
          className="relative w-full h-full overflow-hidden rounded-[var(--r-media,16px)] transition-transform duration-150 ease-out will-change-transform"
        >
        {coverSrc ? (
          <img src={coverSrc} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
        ) : (
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
          >
            <Music2 size={28} />
          </div>
        )}
        {file && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-200 group-hover/spot:opacity-100">
            <Play size={14} className="text-white" aria-hidden />
          </div>
        )}
        </div>
      </div>
      <div className="min-w-0 px-0.5">
        <p className="text-[10px] font-bold uppercase tracking-widest mb-0.5" style={{ color: "var(--music-accent)" }}>
          Top track
        </p>
        <p className="text-xs font-semibold truncate" style={{ color: "var(--music-text-primary)" }}>
          {row.title || "Unknown"}
        </p>
        <p className="text-[11px] truncate mt-0.5" style={{ color: "var(--music-text-muted)" }}>
          {formatListenDuration(row.listenTimeSec)}, {row.playCount} plays
        </p>
      </div>
    </button>
  );
}
