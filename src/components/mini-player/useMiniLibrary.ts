import { useState, useEffect, useMemo, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { ensurePostersForFiles, filesMissingPoster } from "@/posterBackfill";
import { isAudioOnlyPath } from "@/mediaKind";
import { filterMainLibraryEntries } from "@/mainLibraryFilter";
import type { LibrarySnapshot } from "@/lib/libraryConfig";
import type { GalleryEntry } from "@/types";

export function useMiniLibrary() {
  const [library, setLibrary] = useState<GalleryEntry[]>([]);
  const libraryPosterBackfillEpochRef = useRef(0);

  useEffect(() => {
    const run = async () => {
      const posterEpoch = ++libraryPosterBackfillEpochRef.current;
      try {
        const snapshot = await invoke<LibrarySnapshot>("get_library_snapshot");
        const data = snapshot.entries;
        if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
        setLibrary(data);

        const mediaFiles = data.flatMap((e) => (e.kind === "media" ? [e] : e.items));
        const missing = filesMissingPoster(mediaFiles);
        if (missing.length === 0) return;

        void (async () => {
          await ensurePostersForFiles(missing);
          if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
          try {
            const refreshed = await invoke<LibrarySnapshot>("get_library_snapshot");
            if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
            setLibrary(refreshed.entries);
          } catch (e) {
            console.error(e);
          }
        })();
      } catch (e) {
        console.error(e);
      }
    };
    void run();
    const unlisten = listen("library-changed", () => {
      void run();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const videoLibraryEntries = useMemo(
    () => filterMainLibraryEntries(library),
    [library],
  );

  const stripEntries = useMemo(
    () =>
      [...videoLibraryEntries].sort((a, b) => {
        const timeA = a.kind === "media" ? a.created : (a.items[0]?.created || 0);
        const timeB = b.kind === "media" ? b.created : (b.items[0]?.created || 0);
        return timeB - timeA;
      }),
    [videoLibraryEntries],
  );

  const audioPlaylistMini = useMemo(
    () =>
      library
        .flatMap(e => e.kind === 'media' ? [e] : e.items)
        .filter((f) => isAudioOnlyPath(f.path))
        .sort((a, b) =>
          a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }),
        ),
    [library],
  );

  const videoPlaylistMini = useMemo(
    () =>
      library
        .flatMap((e) => (e.kind === "media" ? [e] : e.items))
        .filter((f) => !isAudioOnlyPath(f.path))
        .sort((a, b) =>
          a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }),
        ),
    [library],
  );

  return { videoLibraryEntries, stripEntries, audioPlaylistMini, videoPlaylistMini };
}
