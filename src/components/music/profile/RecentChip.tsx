import { localThumbSrc } from "@/lib/localImageSrc";
import { Music2, Play } from "@/components/icons/blade/icons";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import type { PlayHistoryEntry } from "../musicPlayHistory";
import { musicTrackDragProps } from "../musicDragImage";
import { resolveStatFile, type MediaLookup } from "../stats/statsLookup";

function formatRelativePlayed(ts: number): string {
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

type RecentChipProps = {
  entry: PlayHistoryEntry;
  lookup: MediaLookup;
  onPlay: (file: MediaFile) => void;
  onContextMenu?: (e: React.MouseEvent, file: MediaFile) => void;
  menuOpen?: boolean;
};

export function RecentChip({ entry, lookup, onPlay, onContextMenu, menuOpen }: RecentChipProps) {
  const file = resolveStatFile(entry, lookup);
  const cover = file ? bestCoverPath(file) : null;
  const coverSrc = cover ? localThumbSrc(cover) : null;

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
        "group/recent shrink-0 flex flex-col gap-2.5 w-[6.25rem] sm:w-[6.75rem] text-left",
        file && "cursor-pointer active:scale-[0.98] transition-transform duration-200",
        menuOpen && "ring-1 ring-white/20 rounded-[14px]",
      )}
    >
      <div className="aspect-square w-full flex items-center justify-center overflow-visible">
        <div
          data-squish-cover
          className="relative w-full h-full overflow-hidden rounded-[14px] transition-transform duration-150 ease-out will-change-transform"
        >
          {coverSrc ? (
            <img src={coverSrc} alt="" className="absolute inset-0 w-full h-full" style={{ objectFit: "cover" }} />
          ) : (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
            >
              <Music2 size={20} />
            </div>
          )}
          {file && (
            <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-150 group-hover/recent:opacity-100">
              <Play size={12} className="text-white" aria-hidden />
            </div>
          )}
        </div>
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold truncate leading-tight" style={{ color: "var(--music-text-primary)" }}>
          {entry.title || "Unknown"}
        </p>
        <p className="text-[10px] truncate mt-0.5" style={{ color: "var(--music-text-muted)" }}>
          {formatRelativePlayed(entry.playedAt)}
        </p>
      </div>
    </button>
  );
}
