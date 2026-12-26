import { localThumbSrc } from "@/lib/localImageSrc";
import { Music2 } from "@/components/icons/blade/icons";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import type { MediaFile } from "@/types";
import { cn } from "@/lib/utils";
import type { ListenStat } from "../musicListenStats";
import { musicTrackDragProps } from "../musicDragImage";
import { MusicTrackIndexPlay } from "../MusicTrackIndexPlay";
import { coverForStat, resolveStatFile, statMetaLine, type MediaLookup } from "./statsLookup";

type CompactTrackRowProps = {
  rank: number;
  row: ListenStat;
  lookup: MediaLookup;
  onPlay?: (file: MediaFile) => void;
  onOpen?: (path: string) => void;
  onContextMenu?: (e: React.MouseEvent, file: MediaFile) => void;
  menuOpen?: boolean;
};

export function CompactTrackRow({ rank, row, lookup, onPlay, onOpen, onContextMenu, menuOpen }: CompactTrackRowProps) {
  const file = resolveStatFile(row, lookup);
  const playingPath = useRuforgeStore((s) => s.playingFile?.path);
  const playback = useOptionalMainAudioPlayback();
  const cover = coverForStat(row, lookup);
  const coverSrc = cover ? localThumbSrc(cover) : null;
  const artist = row.artist.trim();
  const isPlaying = !!file && playingPath === file.path;
  const showPauseOnHover = isPlaying && playback != null && !playback.paused;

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
        "group/row flex w-full items-center gap-3 min-w-0 text-left py-2 px-1 rounded-xl transition-colors",
        file ? "cursor-pointer hover:bg-white/[0.04]" : "cursor-default opacity-70",
        menuOpen && "bg-white/[0.06]",
        isPlaying && "bg-white/[0.04]",
      )}
    >
      <MusicTrackIndexPlay
        indexLabel={rank}
        isPlaying={isPlaying}
        showPause={showPauseOnHover}
        iconSize={12}
        labelClassName="text-[11px] font-bold"
      />
      <div className="relative w-11 h-11 shrink-0 overflow-hidden rounded-[12px]">
        {coverSrc ? (
          <img src={coverSrc} alt="" className="w-full h-full" style={{ objectFit: "cover" }} />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{ background: "var(--music-surface-raised)", color: "var(--music-text-muted)" }}
          >
            <Music2 size={16} />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-semibold truncate" style={{ color: isPlaying ? "var(--music-accent)" : "var(--music-text-primary)" }}>
          {row.title || "Unknown"}
        </p>
        <p className="text-xs truncate" style={{ color: "var(--music-text-muted)" }}>
          {artist ? `${artist}, ` : ""}
          {statMetaLine(row.listenTimeSec, row.playCount)}
        </p>
      </div>
    </button>
  );
}
