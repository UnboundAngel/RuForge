import { useMemo, useRef } from "react";
import { bestCoverPath, hasSquareCover } from "@/mediaKind";
import { coverPathChain } from "@/albumCoverPath";
import { readFurthestPlaybackSec } from "@/playbackStorage";
import type { MediaFile } from "@/types";
import {
  buildMultiTrackAlbumGroups,
  dedupeMusicTracks,
  diversifyTracksByArtist,
} from "../musicShelfDedup";
import { primaryArtist } from "../musicArtist";
import { QUICK_PICKS_POOL_CAP } from "../MusicQuickPicksGrid";

export type HomeArtist = { key: string; display: string; tracks: MediaFile[]; cover: string | null };

export type HomeAlbum = {
  albumKey: string;
  artistKey: string;
  album: string;
  artist: string;
  covers: ReturnType<typeof coverPathChain>;
  isSquare: boolean;
  tracks: MediaFile[];
};

/** Seeded shuffle: stable for the session based on a random seed frozen on first render. */
function seededShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  let s = seed;
  for (let i = copy.length - 1; i > 0; i--) {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    const j = Math.abs(s) % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function useHomeShelves(filteredTracks: MediaFile[]) {
  const sessionSeedRef = useRef(Math.floor(Math.random() * 0xffffffff));

  // Quick picks: most-listened first, then seeded shuffle fallback.
  const quickPicks = useMemo(() => {
    const withHistory = filteredTracks
      .map((t) => ({
        file: t,
        secs: readFurthestPlaybackSec(t.path),
      }))
      .filter((x) => x.secs > 30)
      .sort((a, b) => b.secs - a.secs)
      .map((x) => x.file);

    const pool =
      withHistory.length >= 6
        ? withHistory
        : (() => {
            const playedPaths = new Set(withHistory.map((f) => f.path));
            const rest = seededShuffle(
              filteredTracks.filter((f) => !playedPaths.has(f.path)),
              sessionSeedRef.current,
            );
            return [...withHistory, ...rest];
          })();

    return diversifyTracksByArtist(
      dedupeMusicTracks(pool, primaryArtist),
      2,
      QUICK_PICKS_POOL_CAP,
      primaryArtist,
    );
  }, [filteredTracks]);

  // Albums: only multi-track releases; single downloads stay standalone songs.
  const albums = useMemo(() => {
    return buildMultiTrackAlbumGroups(filteredTracks, primaryArtist)
      .slice(0, 12)
      .map((g) => {
        return {
          albumKey: g.albumKey,
          artistKey: g.artistKey,
          album: g.album,
          artist: g.artist,
          covers: coverPathChain(g.tracks[0]!),
          isSquare: hasSquareCover(g.tracks[0]!),
          tracks: g.tracks,
        };
      });
  }, [filteredTracks]);

  // Artists: group by PRIMARY artist only so "Juice WRLD, Trippie Redd" and
  // "Juice WRLD" both map to "Juice WRLD" rather than creating separate entries.
  const artists = useMemo(() => {
    const map = new Map<string, HomeArtist>();
    for (const t of filteredTracks) {
      const raw = t.artist ?? t.albumArtist ?? "";
      if (!raw) continue;
      const primary = primaryArtist(raw);
      const key = primary.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { key, display: primary, tracks: [], cover: bestCoverPath(t) });
      }
      map.get(key)!.tracks.push(t);
    }
    return [...map.values()].sort((a, b) => b.tracks.length - a.tracks.length).slice(0, 12);
  }, [filteredTracks]);

  return { quickPicks, albums, artists };
}
