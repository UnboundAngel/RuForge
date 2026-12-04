import { useState } from "react";
import { FileUp, ListMusic, Plus, ScanText } from "lucide-react";
import { useHotkeyLabel } from "@/hooks/useHotkeys";
import { cn } from "@/lib/utils";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  MUSIC_MENU_ICON_SIZE,
  MUSIC_MENU_TONES,
  MusicFloatingMenu,
  MusicMenuRow,
  MusicMenuSection,
} from "./musicMenuUi";
import { openPlaylistImport, useHasImportInProgress } from "@/playlistImport/importSession";
import { useImportPlaylistM3u8 } from "./useMusicPlaylistM3u8";
import { useNewPlaylistDrop } from "./library-sidebar/LibraryNewPlaylistDrop";

type Props = {
  className: string;
  iconSize: number;
};

/**
 * Spotify's "Create" button: a small menu with a new playlist and, here, .m3u8 and screenshot
 * imports. Songs, albums, artists and playlists dropped on it become a new playlist.
 */
export function MusicNavCreateButton({ className, iconSize }: Props) {
  const createMusicPlaylist = useRuforgeStore((s) => s.createMusicPlaylist);
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  const importM3u8 = useImportPlaylistM3u8();
  const importInProgress = useHasImportInProgress();
  const newPlaylistKey = useHotkeyLabel("music.newPlaylist");
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const drop = useNewPlaylistDrop();

  const pick = (fn: () => void) => () => {
    setAt(null);
    fn();
  };

  return (
    <>
      <button
        type="button"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          setAt(at ? null : { x: r.left, y: r.bottom + 6 });
        }}
        {...drop.attrs}
        className={cn(
          className,
          at && "text-white rotate-45",
          "transition-[transform,background-color,color] duration-200",
          drop.dragging && !drop.over && "text-white bg-white/[0.14] scale-105",
          drop.over &&
            "text-white scale-110 bg-[color-mix(in_srgb,var(--music-accent)_35%,#1f1f1f)] hover:bg-[color-mix(in_srgb,var(--music-accent)_35%,#1f1f1f)]",
        )}
        aria-label="Create"
        aria-haspopup="menu"
        data-tooltip={at || drop.dragging ? undefined : "Create playlist or import"}
      >
        <Plus size={iconSize} />
      </button>
      <MusicFloatingMenu open={at != null} x={at?.x ?? 0} y={at?.y ?? 0} onClose={() => setAt(null)} ariaLabel="Create">
        <MusicMenuSection label="Create" tone={MUSIC_MENU_TONES.playback}>
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.playback}
            icon={<ListMusic size={MUSIC_MENU_ICON_SIZE} />}
            label="Playlist"
            trailing={
              newPlaylistKey ? (
                <span className="text-[11px] text-white/40">{newPlaylistKey}</span>
              ) : undefined
            }
            onClick={pick(() => openMusicPlaylist(createMusicPlaylist()))}
          />
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.playback}
            icon={<FileUp size={MUSIC_MENU_ICON_SIZE} />}
            label="Import .m3u8"
            onClick={pick(() => void importM3u8())}
          />
          <MusicMenuRow
            tone={MUSIC_MENU_TONES.playback}
            icon={<ScanText size={MUSIC_MENU_ICON_SIZE} />}
            label={importInProgress ? "Resume import" : "Import from screenshots"}
            onClick={pick(openPlaylistImport)}
          />
        </MusicMenuSection>
      </MusicFloatingMenu>
    </>
  );
}
