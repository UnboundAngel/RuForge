import { useMemo, type ReactNode } from "react";
import { FileUp, Heart, Hourglass, ListMusic, Repeat, ScanText, type IconType } from "@/components/icons/blade/icons";
import { useHotkeyLabel } from "@/hooks/useHotkeys";
import { cn } from "@/lib/utils";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { openPlaylistImport, useHasImportInProgress } from "@/playlistImport/importSession";
import type { MediaFile } from "@/types";
import { MusicFloatingMenu } from "../musicMenuUi";
import { useImportPlaylistM3u8 } from "../useMusicPlaylistM3u8";
import { useMusicLibraryTracks } from "../useMusicPlaylists";
import { getAllListenStats } from "../musicListenStats";
import { getLikedRecords, resolveLikedFiles } from "../musicLikedTracks";
import { buildMixLookup, forgottenFavoritesMix, MIX_MIN_SONGS, onRepeatMix } from "../musicMixes";
import { primaryArtist } from "../musicArtist";
import { musicTrackIdentityKey } from "../musicShelfDedup";
import { songs } from "./songCount";

type Option = {
  key: string;
  icon: IconType;
  title: string;
  /** What it makes, or, when it cannot yet, what it is waiting for. */
  detail: string;
  disabled?: boolean;
  trailing?: ReactNode;
  run: () => void;
};

type Seed = Pick<Option, "key" | "icon" | "title"> & { files: MediaFile[]; ready: string; waiting: string };

/**
 * Seeds for the "start from" rows, read once per open so the menu never scans on hover. Likes
 * cannot change while the menu is open, so reopening is enough to pick them up.
 */
function useSeeds(open: boolean): Seed[] {
  const tracks = useMusicLibraryTracks();
  return useMemo(() => {
    if (!open) return [];
    const lookup = buildMixLookup(tracks, (f) => musicTrackIdentityKey(f, primaryArtist));
    const stats = getAllListenStats();
    return [
      {
        key: "repeat",
        icon: Repeat,
        title: "On repeat",
        files: onRepeatMix(stats, lookup),
        ready: "Your most played this month",
        waiting: "Play a few songs 3 times this month",
      },
      {
        key: "liked",
        icon: Heart,
        title: "Copy of Liked Songs",
        files: resolveLikedFiles(tracks),
        ready: "Reorder and trim it freely",
        waiting: `Like at least ${MIX_MIN_SONGS} songs first`,
      },
      {
        key: "forgotten",
        icon: Hourglass,
        title: "Forgotten favorites",
        files: forgottenFavoritesMix(getLikedRecords(), stats, lookup),
        ready: "Likes you haven't played in 3 months",
        waiting: "Nothing you've liked has gone quiet yet",
      },
    ];
  }, [open, tracks]);
}

const uniquePaths = (files: MediaFile[]) => [...new Set(files.map((f) => f.path))];

function OptionRow({ option }: { option: Option }) {
  const Icon = option.icon;
  return (
    <button
      type="button"
      role="menuitem"
      disabled={option.disabled}
      onClick={option.run}
      className={cn(
        "group/opt flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors duration-150",
        option.disabled ? "cursor-default" : "hover:bg-white/[0.07]",
      )}
    >
      <span
        className={cn(
          "flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.08] transition-colors duration-200",
          option.disabled
            ? "text-white/30"
            : "text-white/85 group-hover/opt:bg-[color-mix(in_srgb,var(--music-accent)_24%,#1f1f1f)] group-hover/opt:text-white",
        )}
      >
        <Icon size={18} />
      </span>
      <span className="min-w-0 flex-1">
        <span className={cn("block truncate text-[14px] font-semibold", option.disabled ? "text-white/40" : "text-white")}>
          {option.title}
        </span>
        <span className={cn("block truncate text-[12px]", option.disabled ? "text-white/30" : "text-white/55")}>
          {option.detail}
        </span>
      </span>
      {option.trailing}
    </button>
  );
}

/**
 * Spotify's Create menu, filled out: an empty playlist, playlists that start from your listening,
 * then the two imports.
 */
export function LibraryCreateMenu({ at, onClose }: { at: { x: number; y: number } | null; onClose: () => void }) {
  const createMusicPlaylist = useRuforgeStore((s) => s.createMusicPlaylist);
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  const importM3u8 = useImportPlaylistM3u8();
  const importInProgress = useHasImportInProgress();
  const newPlaylistKey = useHotkeyLabel("music.newPlaylist");
  const seeds = useSeeds(at != null);

  const pick = (fn: () => void) => () => {
    onClose();
    fn();
  };
  const seeded = ({ files, ready, waiting, ...rest }: Seed): Option => {
    const enough = files.length >= MIX_MIN_SONGS;
    return {
      ...rest,
      detail: enough ? `${ready}, ${songs(files.length)}` : waiting,
      disabled: !enough,
      run: pick(() => openMusicPlaylist(createMusicPlaylist(uniquePaths(files), rest.title))),
    };
  };

  const create: Option[] = [
    {
      key: "empty",
      icon: ListMusic,
      title: "Playlist",
      detail: "Start empty and fill it as you go",
      trailing: newPlaylistKey ? <span className="shrink-0 text-[11px] text-white/40">{newPlaylistKey}</span> : undefined,
      run: pick(() => openMusicPlaylist(createMusicPlaylist())),
    },
    ...seeds.map(seeded),
  ];
  const imports: Option[] = [
    {
      key: "m3u8",
      icon: FileUp,
      title: "Import .m3u8",
      detail: "A playlist file from another player",
      run: pick(() => void importM3u8()),
    },
    {
      key: "shots",
      icon: ScanText,
      title: importInProgress ? "Resume import" : "Import from screenshots",
      detail: importInProgress ? "Pick up where you left off" : "Read a playlist off screenshots of any app",
      run: pick(openPlaylistImport),
    },
  ];

  return (
    <MusicFloatingMenu open={at != null} x={at?.x ?? 0} y={at?.y ?? 0} onClose={onClose} ariaLabel="Create" width={320}>
      <div role="group" aria-label="Create" className="flex flex-col">
        {create.map((o) => (
          <OptionRow key={o.key} option={o} />
        ))}
      </div>
      <div className="mx-3 my-1 h-px bg-white/[0.08]" aria-hidden />
      <div role="group" aria-label="Import" className="flex flex-col">
        {imports.map((o) => (
          <OptionRow key={o.key} option={o} />
        ))}
      </div>
    </MusicFloatingMenu>
  );
}
