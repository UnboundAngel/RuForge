import { memo, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { Video, Layers } from "lucide-react";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { getPlaybackThumbnailBar } from "@/playbackStorage";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import type { MediaFile } from "@/types";

export const MediaStripCard = memo(function MediaStripCard({
  title,
  poster,
  playlistCount,
  file,
  active,
  onSelect,
  fluid = false,
}: {
  title: string;
  poster: string | null | undefined;
  playlistCount: number | null;
  file: MediaFile;
  active: boolean;
  onSelect: (file: MediaFile) => void;
  /** Fill a grid cell instead of the fixed strip width. */
  fluid?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const bar = playlistCount == null ? getPlaybackThumbnailBar(file.path, file.duration) : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(file)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group flex shrink-0 flex-col gap-1.5 rounded-xl p-1 text-left transition-colors duration-150 hover:bg-white/[0.05] ${fluid ? "w-full min-w-0" : "w-32"}`}
    >
      <span
        data-squish-cover
        className={`rf-art-clip relative block aspect-video w-full bg-[color:var(--rf-field)] transition-[opacity,transform] duration-150 [--rf-art-r:8px] ${
          active || fluid ? "" : "opacity-70 group-hover:opacity-100"
        }`}
      >
        {poster ? (
          <img
            src={convertFileSrc(poster)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : playlistCount != null ? (
          <Layers size={16} className="absolute inset-0 m-auto text-stone-600" aria-hidden />
        ) : (
          <Video size={16} className="absolute inset-0 m-auto text-stone-600" strokeWidth={1.5} aria-hidden />
        )}
        {playlistCount != null && (
          <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 py-px text-[9px] font-semibold tabular-nums text-white">
            <Layers size={9} aria-hidden />
            {playlistCount}
          </span>
        )}
        {file.duration > 0 && playlistCount == null && (
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-px text-[9px] font-semibold tabular-nums text-white">
            {formatDuration(file.duration)}
          </span>
        )}
        {bar?.show && (
          <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
            <span className="block h-full bg-[color:var(--accent)]" style={{ width: `${bar.widthPct}%` }} />
          </span>
        )}
        {active && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/45">
            <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">
              Playing
            </span>
          </span>
        )}
      </span>
      <HoverMarqueeText
        text={title}
        active={hovered}
        className={`px-0.5 text-[11px] font-medium leading-tight ${active ? "text-[color:var(--accent)]" : "text-stone-200"}`}
      />
    </button>
  );
});
