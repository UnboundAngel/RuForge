import { useEffect, useMemo, useState } from "react";
import { collectLikedCoverPaths } from "@/components/music/LikedSongsCover";
import { playlistCoverFile, resolveMusicPlaylistTracks } from "@/components/music/musicPlaylists";
import { useMusicLibraryTracks, useMusicPlaylistRecords } from "@/components/music/useMusicPlaylists";
import { bestCoverPath } from "@/mediaKind";
import { localImageSrc } from "@/lib/localImageSrc";
import { splitAlbumTitle } from "@/lib/playlistDisplayTitle";
import { extractProminentColor, extractProminentColorFromPath } from "@/prominentColor";

/** Where a note names one of the user's own playlists. */
export const PLAYLIST_TOKEN = "[playlist]";
const FALLBACK_NAME = "that playlist";
const MAX_NAME = 28;

export type NotePlaylist = { name: string; cover: string | null; color: string | null };

/** A local image's vibrant color. A direct read fails outside the fs scope; the thumb URL still decodes there. */
export async function sampleImageColor(path: string): Promise<string | null> {
  return (await extractProminentColorFromPath(path)) ?? (await extractProminentColor(localImageSrc(path, { thumb: true })));
}

export const clipNoteName = (name: string, max = MAX_NAME) => (name.length > max ? `${name.slice(0, max - 1).trimEnd()}…` : name);

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const distance = (a: string, b: string) => {
  const [x, y] = [rgb(a), rgb(b)];
  return Math.hypot(x[0]! - y[0]!, x[1]! - y[1]!, x[2]! - y[2]!);
};

/**
 * The music playlist the user touched last, for a note that teases them about it. Of a mosaic's arts the one
 * whose color stands furthest from the card's tint is shown, and the name is written in that color.
 * Off (null) for every card whose note does not name a playlist, so those do no library work.
 */
export function useNotePlaylist(tint: string | null): NotePlaylist | null {
  const records = useMusicPlaylistRecords();
  const library = useMusicLibraryTracks();
  const picked = useMemo(() => {
    if (!tint) return null;
    // Album downloads are named by the artist, so teasing the user about them misses.
    const record = records.find((r) => !r.system && !r.album && r.title.trim() && !splitAlbumTitle(r.title).isAlbum);
    if (!record) return { name: FALLBACK_NAME, covers: [] as string[] };
    const tracks = resolveMusicPlaylistTracks(record, library).tracks;
    const coverFile = playlistCoverFile(record, tracks, library);
    const own = coverFile ? bestCoverPath(coverFile) : null;
    const title = splitAlbumTitle(record.title).title;
    return {
      name: clipNoteName(title),
      covers: own ? [own] : collectLikedCoverPaths(tracks, 4),
    };
  }, [tint, records, library]);

  const [best, setBest] = useState<{ cover: string; color: string | null } | null>(null);
  useEffect(() => {
    setBest(null);
    if (!picked || !tint || picked.covers.length === 0) return;
    let live = true;
    void Promise.all(picked.covers.map(sampleImageColor)).then((colors) => {
      if (!live) return;
      let i = 0;
      colors.forEach((c, k) => {
        const top = colors[i];
        if (c && (!top || distance(c, tint) > distance(top, tint))) i = k;
      });
      setBest({ cover: picked.covers[i]!, color: colors[i] ?? null });
    });
    return () => {
      live = false;
    };
  }, [picked, tint]);

  if (!picked) return null;
  return { name: picked.name, cover: best?.cover ?? null, color: best?.color ?? null };
}
