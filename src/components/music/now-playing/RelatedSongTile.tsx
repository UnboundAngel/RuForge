import { useState } from "react";
import type { MediaFile } from "@/types";
import { coverPathChain } from "@/albumCoverPath";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "../HoverMarqueeText";
import { MusicMissingCover } from "../MusicMissingCover";

export function RelatedSongTile({
  file,
  onPlay,
}: {
  file: MediaFile;
  onPlay: (file: MediaFile) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const artistLabel = file.artist ?? file.albumArtist ?? "Unknown artist";

  return (
    <button
      type="button"
      onClick={() => onPlay(file)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn(
        "group/rel flex w-[11.5rem] shrink-0 flex-col gap-1.5 text-left rounded-xl p-1.5 transition-[background-color] duration-150 border-0",
        hovered ? "bg-[color:var(--music-surface-raised)]" : "bg-transparent",
      )}
    >
      <div className="flex h-[6.5rem] w-full items-center justify-center overflow-visible">
        <div
          data-squish-cover
          className="relative h-full w-full overflow-hidden rounded-lg transition-transform duration-150 ease-out will-change-transform"
        >
          <FallbackImg
            src={coverPathChain(file)}
            local
            className="absolute inset-0 block h-full w-full object-cover object-center"
            fallback={<MusicMissingCover className="absolute inset-0 h-full w-full" />}
          />
        </div>
      </div>
      <div className="min-w-0 px-0.5">
        <HoverMarqueeText
          text={file.name}
          active={hovered}
          className="text-[12px] font-semibold text-[var(--music-text-primary)]"
          layoutKey={`${file.path}:title`}
        />
        <div className="mt-0.5 min-w-0">
          <HoverMarqueeText
            text={artistLabel}
            active={hovered}
            className="text-[11px] text-[var(--music-text-muted)]"
            layoutKey={`${file.path}:artist`}
          />
        </div>
      </div>
    </button>
  );
}
