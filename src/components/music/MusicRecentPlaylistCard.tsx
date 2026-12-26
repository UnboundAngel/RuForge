import { useState } from "react";
import { ListMusic, Ellipsis } from "@/components/icons/blade/icons";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { TrackMosaicCover } from "./LikedSongsCover";
import { HoverMarqueeText } from "./HoverMarqueeText";
import { musicCollectionDragProps, type MusicCollection } from "./add-songs/musicCollectionDrag";
import { musicTrackDragProps } from "./musicDragImage";

type Props = {
  title: string;
  tracks: MediaFile[];
  /** Overrides the default "N songs" meta (e.g. relative time for singles). */
  metaLabel?: string;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  /** Lets the card be dragged onto Your Library. */
  drag?: MusicCollection | null;
};

export function MusicRecentPlaylistCard({
  title,
  tracks,
  metaLabel,
  onClick,
  onContextMenu,
  drag,
}: Props) {
  const count = tracks.length;
  const secondary =
    metaLabel ??
    `${count} song${count !== 1 ? "s" : ""}`;

  const playingFile = useRuforgeStore((s) => s.playingFile);
  const playback = useOptionalMainAudioPlayback();
  const isActive =
    !!playingFile && tracks.some((t) => t.path === playingFile.path);
  const showPauseOnHover = isActive && playback != null && !playback.paused;
  const [hovered, setHovered] = useState(false);

  return (
    <button
      type="button"
      {...(drag ? musicCollectionDragProps(drag) : musicTrackDragProps(tracks.length === 1 ? tracks[0] : null))}
      onClick={onClick}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu?.(e);
      }}
      className="group/pl relative overflow-hidden flex items-center gap-4 px-3 py-3.5 rounded-2xl text-left transition-all duration-300 w-full min-w-0 hover:bg-white/[0.04] active:scale-[0.995]"
    >
      <div
        className="absolute inset-0 opacity-0 group-hover/pl:opacity-100 transition-opacity duration-500 pointer-events-none rounded-2xl"
        style={{
          background:
            "linear-gradient(90deg, rgba(255,255,255,0.04) 0%, rgba(255,255,255,0.02) 55%, transparent 100%)",
        }}
      />

      <div className="relative w-[4.5rem] h-[4.5rem] shrink-0 overflow-hidden rounded-[1.25rem]">
        <TrackMosaicCover files={tracks} className="w-full h-full transition-transform duration-300 group-hover/pl:scale-105" />
        <div className="absolute inset-0 bg-black/30 opacity-0 group-hover/pl:opacity-100 flex items-center justify-center transition-opacity duration-300 rounded-[1.25rem]">
          <PlayPauseMorphIcon
            playing={showPauseOnHover}
            size={26}
            className={showPauseOnHover ? "text-white" : "text-white ml-0.5"}
          />
        </div>
      </div>

      <div className="flex-grow min-w-0 z-10 overflow-hidden">
        <HoverMarqueeText
          text={title}
          active={hovered}
          layoutKey={`${title}:${tracks[0]?.path ?? "pl"}:recent-title`}
          className={`text-[17px] font-semibold tracking-tight leading-tight ${
            isActive ? "text-[var(--music-accent)]" : "text-[var(--music-text-primary)]"
          } group-hover/pl:text-white transition-colors`}
        />
        <div
          className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-medium mt-1 min-w-0"
          style={{ color: "var(--music-text-secondary)" }}
        >
          <span
            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full shrink-0"
            style={{
              color: "rgba(74, 222, 128, 0.95)",
              background: "rgba(74, 222, 128, 0.1)",
            }}
          >
            <ListMusic className="w-3.5 h-3.5" />
            Downloaded
          </span>
          <span className="whitespace-nowrap">{secondary}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 z-10 shrink-0 overflow-hidden max-w-0 opacity-0 group-hover/pl:max-w-28 group-hover/pl:opacity-100 group-hover/pl:pr-1 transition-[opacity,max-width,padding] duration-[300ms,0ms,0ms] delay-[0ms,300ms,300ms] group-hover/pl:delay-0">
        <span
          className="p-2.5 rounded-full"
          style={{ background: "rgba(255,255,255,0.1)", color: "var(--music-text-primary)" }}
        >
          <PlayPauseMorphIcon
            playing={showPauseOnHover}
            size={16}
            className={showPauseOnHover ? undefined : "ml-0.5"}
          />
        </span>
        {onContextMenu && (
          <span
            className="p-2.5 rounded-full inline-flex"
            style={{ color: "var(--music-text-muted)" }}
            onClick={(e) => {
              e.stopPropagation();
              onContextMenu(e);
            }}
          >
            <Ellipsis className="w-5 h-5" />
          </span>
        )}
      </div>
    </button>
  );
}
