import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { dirname } from "@tauri-apps/api/path";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isAudioOnlyPath } from "@/mediaKind";
import { pathBaseName } from "@/lib/pathKey";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import type { GalleryEntry } from "@/types";

export function useFolderAudioNeighbors() {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const setFolderAudioPlaylist = useRuforgeStore((s) => s.setFolderAudioPlaylist);

  useEffect(() => {
    let cancel = false;
    void (async () => {
      const path = useRuforgeStore.getState().playingFile?.path;
      if (!path) {
        setFolderAudioPlaylist([]);
        useRuforgeStore.getState().setMusicQueueSource(null);
        return;
      }

      const alreadyQueued = (snap: ReturnType<typeof useRuforgeStore.getState>) =>
        snap.folderAudioPlaylist.some((f) => f.path === path) || snap.musicEndlessExtended;

      if (alreadyQueued(useRuforgeStore.getState())) return;

      try {
        const itemDir = await dirname(path);
        const bucketDir = await dirname(itemDir);
        const bucketName = pathBaseName(bucketDir).toLowerCase();
        const BUCKET_NAMES = ["videos", "music", "movies", "shows", "playlists"];
        const scanDir = BUCKET_NAMES.includes(bucketName) ? bucketDir : itemDir;
        const scannedRaw = await invoke<GalleryEntry[]>("scan_dir_for_neighbors", { dir: scanDir });
        if (cancel) return;
        const latest = useRuforgeStore.getState();
        if (latest.playingFile?.path !== path) return;
        if (alreadyQueued(latest)) return;

        const scanned = flattenGalleryScanToMediaFiles(scannedRaw);
        const isAudio = isAudioOnlyPath(path);
        const neighbors = scanned
          .filter((f) => isAudioOnlyPath(f.path) === isAudio)
          .sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }));

        setFolderAudioPlaylist(neighbors);
      } catch (e) {
        console.error(e);
        if (!cancel) setFolderAudioPlaylist([]);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [playingFile?.path, setFolderAudioPlaylist]);
}
