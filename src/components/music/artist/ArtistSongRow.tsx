import { localThumbSrc } from "@/lib/localImageSrc";
import { motion } from "framer-motion";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { bestCoverPath } from "@/mediaKind";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import type { MediaFile } from "@/types";
import { MusicMissingCover } from "../MusicMissingCover";
import { resolveDisplayAlbum } from "../musicShelfDedup";
import { MusicLikeButton } from "../MusicLikeButton";
import { MusicTrackIndexPlay } from "../MusicTrackIndexPlay";
import { musicTrackDragProps } from "../musicDragImage";

// ---- Song row --------------------------------------------------------------

type SongRowProps = {
  file: MediaFile;
  index: number;
  isPlaying: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  menuOpen?: boolean;
  motionDelay: number;
  rowHoverBg: string;
};

export function SongRow({ file, index, isPlaying, onClick, onContextMenu, menuOpen, motionDelay, rowHoverBg }: SongRowProps) {
  const cover = bestCoverPath(file);
  const coverSrc = cover ? localThumbSrc(cover) : null;
  const displayTitle = file.canonicalTitle || file.name;
  const displayAlbum = resolveDisplayAlbum(file);
  const playback = useOptionalMainAudioPlayback();
  const showPauseOnHover = isPlaying && playback != null && !playback.paused;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1], delay: motionDelay }}
      className="group/row flex items-center gap-3 px-4 py-2 rounded-lg cursor-pointer" {...musicTrackDragProps(file)}
      onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = rowHoverBg; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = ""; }}
      onClick={onClick}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu?.(e); }}
    >
      <MusicTrackIndexPlay
        indexLabel={index + 1}
        isPlaying={isPlaying}
        showPause={showPauseOnHover}
        iconSize={12}
        className="h-7 w-7"
        labelClassName="text-xs"
      />

      <div
        className="w-10 h-10 shrink-0 overflow-hidden"
        style={{ borderRadius: "var(--music-card-radius, 10px)" }}
      >
        {coverSrc ? (
          <img
            src={coverSrc}
            alt=""
            className="w-full h-full"
            style={{ objectFit: "cover" }}
          />
        ) : (
          <MusicMissingCover className="w-full h-full" />
        )}
      </div>

      {/* Title + album name */}
      <div className="flex-1 min-w-0">
        <div
          className="text-sm font-medium truncate leading-snug"
          style={{ color: isPlaying ? "var(--music-accent)" : "var(--music-text-primary)" }}
        >
          {displayTitle}
        </div>
        {displayAlbum && (
          <div className="text-xs truncate mt-px" style={{ color: "var(--music-text-muted)" }}>
            {displayAlbum}
          </div>
        )}
      </div>

      {/* Duration */}
      <div className="text-xs shrink-0 tabular-nums w-10 text-right" style={{ color: "var(--music-text-muted)" }}>
        {formatDuration(file.duration)}
      </div>

      <MusicLikeButton
        file={file}
        size={15}
        className={menuOpen ? "opacity-100" : "opacity-0 group-hover/row:opacity-100 shrink-0"}
      />

      {onContextMenu && (
        <button
          type="button"
          className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full border-0 bg-transparent transition-opacity duration-100 ${menuOpen ? "opacity-100" : "opacity-0 group-hover/row:opacity-60"}`}
          style={{ color: "var(--music-text-muted)" }}
          onClick={(e) => { e.stopPropagation(); onContextMenu(e); }}
          aria-label="More options"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
            <circle cx="5" cy="12" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/>
          </svg>
        </button>
      )}
    </motion.div>
  );
}
