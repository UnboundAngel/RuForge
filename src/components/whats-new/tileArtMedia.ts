import { useMemo } from "react";
import { coverPathChain } from "@/albumCoverPath";
import { useLibraryTags } from "@/lib/libraryTagsStore";
import { orderVideoTags, videoKey, type LibraryTag } from "@/lib/libraryTags";
import { galleryEntryItems } from "@/mainLibraryFilter";
import { isAudioOnlyPath } from "@/mediaKind";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { useAllTags } from "../library/tags/useVideoTags";

const SHOWN_TAGS = 2;
// More than any tile shows, so the recap pile can skip covers that print badly.
const SHOWN_SONGS = 10;

export type ArtSong = { key: string; covers: string[] };

// Few pictures keep the Store tile calm behind its logo and badge.
export const WALL_SIZE = 3;

function thumbChain(f: MediaFile): string[] {
  return [f.thumbnailPath, f.ruforgePosterPath].filter((p): p is string => !!p);
}

function newestFirst(files: MediaFile[]): MediaFile[] {
  return [...files].sort((a, b) => b.created - a.created);
}

/** Splits the library once per snapshot: videos that have a picture, songs newest first. */
function useLibraryFiles() {
  const entries = useRuforgeStore((s) => s.entries);
  return useMemo(() => {
    const videos: MediaFile[] = [];
    const songs: MediaFile[] = [];
    for (const entry of entries) {
      for (const f of galleryEntryItems(entry)) {
        if (isAudioOnlyPath(f.path)) songs.push(f);
        else if (f.thumbnailPath || f.ruforgePosterPath) videos.push(f);
      }
    }
    return { videos: newestFirst(videos), songs: newestFirst(songs) };
  }, [entries]);
}

/** The user's newest tagged video and its tags; failing that their newest video, or none, with whatever tags they made. */
export function useArtVideo(): { thumbs: string[]; tags: LibraryTag[] } {
  const { videos } = useLibraryFiles();
  const refsByVideo = useLibraryTags((s) => s.videos);
  const tags = useAllTags();
  return useMemo(() => {
    if (!videos.length) return { thumbs: [], tags: tags.slice(0, SHOWN_TAGS) };
    const byId = new Map(tags.map((t) => [t.id, t]));
    const tagged = videos.find((v) => refsByVideo[videoKey(v)]?.some((r) => byId.has(r.tagId)));
    const video = tagged ?? videos[0];
    const own = tagged
      ? orderVideoTags(refsByVideo[videoKey(tagged)] ?? []).flatMap((r) => byId.get(r.tagId) ?? [])
      : tags;
    return { thumbs: thumbChain(video), tags: own.slice(0, SHOWN_TAGS) };
  }, [videos, refsByVideo, tags]);
}

/** Candidate chains for the user's newest pictures: video thumbnails first, then song covers. */
export function useArtWall(): string[][] {
  const { videos, songs } = useLibraryFiles();
  return useMemo(() => {
    const thumbs = videos.slice(0, WALL_SIZE).map(thumbChain);
    const covers = songs.slice(0, WALL_SIZE - thumbs.length).map(coverPathChain);
    return [...thumbs, ...covers.filter((c) => c.length)];
  }, [videos, songs]);
}

export function useArtSongs(): ArtSong[] {
  const { songs } = useLibraryFiles();
  return useMemo(
    () =>
      songs.slice(0, SHOWN_SONGS).map((f) => ({ key: f.path, covers: coverPathChain(f) })),
    [songs],
  );
}
