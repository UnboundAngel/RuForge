import { useState, type HTMLAttributes, type ReactNode } from "react";
import { MoreHorizontal, Play, Volume2 } from "lucide-react";
import { coverPathChain } from "@/albumCoverPath";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { cn } from "@/lib/utils";
import type { MediaFile } from "@/types";
import { HoverMarqueeText } from "../HoverMarqueeText";
import { MusicMissingCover } from "../MusicMissingCover";
import { displaySongTitle } from "../musicTitleDisplay";

type Props = {
  file: MediaFile | null;
  title: string;
  artist: string;
  active: boolean;
  menuOpen: boolean;
  /** Sits where the menu button is until the row is hovered. */
  restLabel?: ReactNode;
  /** Before the art: the rank in Most played. */
  lead?: ReactNode;
  onPlay: () => void;
  onMenu: (x: number, y: number) => void;
  rowProps?: HTMLAttributes<HTMLDivElement>;
};

/** One song in the Queue or Recent panel: art, title, artist. Everything else waits for hover. */
export function PanelTrackRow({ file, title, artist, active, menuOpen, restLabel, lead, onPlay, onMenu, rowProps }: Props) {
  const [hovered, setHovered] = useState(false);
  const missing = <MusicMissingCover className="w-full h-full" />;
  return (
    <div
      {...rowProps}
      className="rf-panel-row group relative flex shrink-0 items-center h-14 px-2 mx-1 rounded-lg cursor-pointer select-none"
      data-active={active ? "true" : "false"}
      data-menu-open={menuOpen ? "true" : undefined}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={onPlay}
      onContextMenu={(e) => {
        e.preventDefault();
        onMenu(e.clientX, e.clientY);
      }}
    >
      <div className={cn("flex min-w-0 flex-1 items-center gap-3", restLabel ? "pr-[74px]" : "pr-12")}>
        {lead}
        <div className="relative w-10 h-10 shrink-0 overflow-hidden rounded-md bg-white/[0.04]">
          {file ? (
            <FallbackImg src={coverPathChain(file)} local thumb fallback={missing} className="w-full h-full object-cover" />
          ) : (
            missing
          )}
          <span className="rf-panel-row-cue absolute inset-0 flex items-center justify-center bg-black/45 text-white" aria-hidden>
            {active ? <Volume2 size={16} /> : <Play size={14} fill="currentColor" />}
          </span>
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          <HoverMarqueeText
            text={displaySongTitle(title, artist)}
            active={hovered}
            className={cn(
              "text-[14px] font-medium leading-5",
              active ? "text-[color:var(--music-accent)]" : "text-white/90",
            )}
          />
          <span className="truncate text-[12px] leading-4 text-white/50">{artist}</span>
        </div>
      </div>
      {restLabel && <span className="rf-panel-row-rest absolute right-3 text-[12px] tabular-nums text-white/45">{restLabel}</span>}
      <button
        type="button"
        className="rf-panel-row-menu absolute right-2 w-7 h-7 flex items-center justify-center rounded-full text-white/60 hover:text-white hover:bg-white/[0.08]"
        onClick={(e) => {
          e.stopPropagation();
          onMenu(e.clientX, e.clientY);
        }}
        aria-label="More options"
      >
        <MoreHorizontal size={16} />
      </button>
    </div>
  );
}
