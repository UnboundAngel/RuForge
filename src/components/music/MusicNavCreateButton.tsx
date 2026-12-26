import { useState } from "react";
import { CreateIcon } from "@/components/icons/blade/BladeNextIcons";
import { cn } from "@/lib/utils";
import { useNewPlaylistDrop } from "./library-sidebar/LibraryNewPlaylistDrop";
import { LibraryCreateMenu } from "./library-sidebar/LibraryCreateMenu";
import { menuAnchorPoint } from "./musicMenuPlacement";

type Props = {
  className: string;
  iconSize: number;
};

/**
 * Spotify's "Create" button: new playlists, empty or started from your listening, and the
 * .m3u8 and screenshot imports. Songs, albums, artists and playlists dropped on it become a new playlist.
 */
export function MusicNavCreateButton({ className, iconSize }: Props) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const drop = useNewPlaylistDrop();

  return (
    <>
      <button
        type="button"
        data-tip-anchor="new-playlist"
        onClick={(e) => setAt(at ? null : menuAnchorPoint(e.currentTarget, "start"))}
        {...drop.attrs}
        className={cn(
          className,
          at && "text-white",
          "transition-[transform,background-color,color] duration-200",
          drop.dragging && !drop.over && "text-white bg-white/[0.14] scale-105",
          drop.over &&
            "text-white scale-110 bg-[color-mix(in_srgb,var(--music-accent)_35%,#1f1f1f)] hover:bg-[color-mix(in_srgb,var(--music-accent)_35%,#1f1f1f)]",
        )}
        aria-label="Create"
        aria-haspopup="menu"
        data-tooltip={at || drop.dragging ? undefined : "Create playlist or import"}
      >
        <CreateIcon open={at != null} size={iconSize} />
      </button>
      <LibraryCreateMenu at={at} onClose={() => setAt(null)} />
    </>
  );
}
