import { useMemo } from "react";
import { Play } from "@/components/icons/blade/icons";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { musicCollectionDragProps } from "./add-songs/musicCollectionDrag";
import { TrackMosaicCover } from "./LikedSongsCover";
import { MusicShelf } from "./MusicShelf";
import { MUSIC_SHELF_GAP_HOME_PX } from "./musicShelfGaps";
import { primaryArtist, rawArtistFromFile } from "./musicArtist";
import { getAllListenStats } from "./musicListenStats";
import { getLikedRecords } from "./musicLikedTracks";
import { buildMixLookup, forgottenFavoritesMix, MIX_MIN_SONGS, mixArtistLine, onRepeatMix } from "./musicMixes";
import { musicQueueSource, type MusicQueueSource } from "./musicQueueSource";
import { musicTrackIdentityKey } from "./musicShelfDedup";

type Props = {
  tracks: MediaFile[];
  onPlayFile: (file: MediaFile, playlist: MediaFile[], source: MusicQueueSource) => void;
};

function MixCard({ title, files, onPlay }: { title: string; files: MediaFile[]; onPlay: () => void }) {
  return (
    <button
      type="button"
      {...musicCollectionDragProps({ kind: "playlist", title, tracks: files })}
      onClick={onPlay}
      className="group/card flex w-36 md:w-40 shrink-0 snap-start flex-col gap-3 text-left"
    >
      <div className="relative w-32 h-32 md:w-36 md:h-36">
        <TrackMosaicCover files={files} className="w-full h-full" thumb />
        <div className="absolute inset-0 flex items-center justify-center rounded-[var(--music-card-radius,14px)] bg-black/45 opacity-0 transition-opacity duration-300 group-hover/card:opacity-100">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--music-accent)]">
            <Play size={18} className="ml-0.5 text-white" />
          </span>
        </div>
      </div>
      <div className="min-w-0 pr-2">
        <p className="truncate text-sm font-semibold text-[color:var(--music-text-primary)]">{title}</p>
        <p className="line-clamp-2 text-xs text-[color:var(--music-text-secondary)]">{mixArtistLine(files, (f) => primaryArtist(rawArtistFromFile(f)))}</p>
      </div>
    </button>
  );
}

/** Mixes built from listening history: songs on repeat lately, and liked songs gone quiet. */
export function MusicHomeMixes({ tracks, onPlayFile }: Props) {
  const likedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const mixes = useMemo(() => {
    const lookup = buildMixLookup(tracks, (f) => musicTrackIdentityKey(f, primaryArtist));
    const stats = getAllListenStats();
    return [
      { title: "On repeat", files: onRepeatMix(stats, lookup) },
      { title: "Forgotten favorites", files: forgottenFavoritesMix(getLikedRecords(), stats, lookup) },
    ].filter((m) => m.files.length >= MIX_MIN_SONGS);
    // Likes change the forgotten list; the key list is the signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tracks, likedKeys]);

  if (mixes.length === 0) return null;
  return (
    <MusicShelf title="Made from your listening" gap={MUSIC_SHELF_GAP_HOME_PX}>
      {mixes.map((m) => (
        <MixCard
          key={m.title}
          title={m.title}
          files={m.files}
          onPlay={() => onPlayFile(m.files[0], m.files, musicQueueSource("stats", m.title))}
        />
      ))}
    </MusicShelf>
  );
}
