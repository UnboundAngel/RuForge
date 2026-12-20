import { useEffect, useMemo, useState } from "react";
import { localImageSrc } from "@/lib/localImageSrc";
import type { MediaFile } from "@/types";
import { isAudioOnlyPath } from "@/mediaKind";
import { coverPathChain } from "@/albumCoverPath";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import {
  ensureArtistMetaSidecar,
  readArtistMetaSidecar,
  readMusicMeta,
  type ArtistInfo,
} from "@/lib/musicMeta";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  artistKeyFromFile,
  fileMatchesArtistKey,
  primaryArtist,
  rawArtistFromFile,
} from "../musicArtist";
import {
  buildNowPlayingCredits,
  parseYoutubeCreditGroups,
  type CreditPerson,
} from "../musicYoutubeCredits";

const RELATED_LIMIT = 8;

export function useNowPlayingArtist(playingFile: MediaFile, artist: string) {
  const [creditPeople, setCreditPeople] = useState<CreditPerson[]>([]);
  const [artistInfo, setArtistInfo] = useState<ArtistInfo | null>(null);
  const entries = useRuforgeStore((s) => s.entries);

  const artistKey = artistKeyFromFile(playingFile);

  const libraryTracks = useMemo(
    () => flattenGalleryScanToMediaFiles(entries).filter((f) => isAudioOnlyPath(f.path)),
    [entries],
  );

  const artistTracks = useMemo(
    () => (artistKey ? libraryTracks.filter((t) => fileMatchesArtistKey(t, artistKey)) : []),
    [libraryTracks, artistKey],
  );

  const relatedSongs = useMemo(
    () => artistTracks.filter((t) => t.path !== playingFile.path).slice(0, RELATED_LIMIT),
    [artistTracks, playingFile.path],
  );

  const artistCoverCandidates = useMemo(() => {
    const list: string[] = [];
    const pushFile = (file: MediaFile) => {
      for (const p of coverPathChain(file)) {
        if (!list.includes(p)) list.push(p);
      }
    };
    // Prefer the playing track — its cover is already proven in the bar.
    pushFile(playingFile);
    if (artistKey) {
      for (const track of libraryTracks) {
        if (track.path === playingFile.path) continue;
        if (!fileMatchesArtistKey(track, artistKey)) continue;
        pushFile(track);
        if (list.length >= 12) break;
      }
    }
    return list;
  }, [libraryTracks, artistKey, playingFile]);

  const aboutCovers = useMemo(() => {
    const seenAlbums = new Set<string>();
    const out: string[][] = [];
    for (const t of [playingFile, ...artistTracks.filter((f) => f.path !== playingFile.path)]) {
      const album = (t.canonicalAlbum ?? t.album ?? "").trim().toLowerCase();
      if (album && seenAlbums.has(album)) continue;
      const chain = coverPathChain(t);
      if (chain.length === 0) continue;
      if (album) seenAlbums.add(album);
      out.push(chain.map((p) => localImageSrc(p)));
      if (out.length >= 5) break;
    }
    return out;
  }, [playingFile, artistTracks]);

  const artistDisplayName = useMemo(() => {
    if (artistInfo?.name) return artistInfo.name;
    if (artist) return artist;
    const raw = rawArtistFromFile(playingFile);
    return raw ? primaryArtist(raw) : "Artist";
  }, [artistInfo, artist, playingFile]);

  const artistBlurb = useMemo(() => {
    const bits: string[] = [];
    if (artistInfo?.disambiguation) bits.push(artistInfo.disambiguation);
    if (artistInfo?.genres?.length) bits.push(artistInfo.genres.slice(0, 3).join(" · "));
    if (artistInfo?.originCity) {
      bits.push(
        artistInfo.country
          ? `${artistInfo.originCity}, ${artistInfo.country}`
          : artistInfo.originCity,
      );
    }
    const count = artistTracks.length;
    if (count > 0) bits.push(`${count} ${count === 1 ? "song" : "songs"} in library`);
    return bits.join(" · ");
  }, [artistInfo, artistTracks]);

  useEffect(() => {
    let cancelled = false;
    void readMusicMeta(playingFile.path).then((meta) => {
      if (cancelled) return;
      const groups = parseYoutubeCreditGroups(meta?.youtube?.description);
      setCreditPeople(buildNowPlayingCredits(groups, artist || null));
    });
    return () => {
      cancelled = true;
    };
  }, [playingFile.path, artist]);

  useEffect(() => {
    if (!artist) {
      setArtistInfo(null);
      return;
    }
    let cancelled = false;
    void (async () => {
      let info = await readArtistMetaSidecar(artist).catch(() => null);
      if (!info) {
        await ensureArtistMetaSidecar(artist, false).catch(() => false);
        info = await readArtistMetaSidecar(artist).catch(() => null);
      }
      if (!cancelled) setArtistInfo(info);
    })();
    return () => {
      cancelled = true;
    };
  }, [artist]);

  return {
    artistKey,
    artistInfo,
    artistTracks,
    relatedSongs,
    artistCoverCandidates,
    aboutCovers,
    artistDisplayName,
    artistBlurb,
    creditPeople,
  };
}
