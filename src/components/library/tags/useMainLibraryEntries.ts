import { useMemo } from "react";
import { videoKey } from "@/lib/libraryTags";
import { filterMainLibraryEntries } from "@/mainLibraryFilter";
import type { GalleryEntry } from "@/types";
import { useHiddenTagVideoKeys } from "./useVideoTags";

/** The main library: no songs, minus videos whose tag hides them (they stay on the tag page). */
export function useMainLibraryEntries(entries: GalleryEntry[]): GalleryEntry[] {
  const hiddenByTag = useHiddenTagVideoKeys();
  return useMemo(() => {
    const visible = filterMainLibraryEntries(entries);
    if (!hiddenByTag.size) return visible;
    return visible.filter((e) => e.kind !== "media" || !hiddenByTag.has(videoKey(e)));
  }, [entries, hiddenByTag]);
}
