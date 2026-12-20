import { useMemo } from "react";
import { flattenGalleryScanToMediaFiles } from "@/galleryScan";
import { indexOfPath } from "@/lib/mediaPathMatch";
import { isAudioOnlyPath } from "@/mediaKind";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { musicAdvanceLoopOpts } from "../musicAdvanceQueue";

/** The playlist the engine advances through, plus the loop options derived from it. */
export function useMusicPlaylistState() {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const folderAudioPlaylist = useRuforgeStore((s) => s.folderAudioPlaylist);
  const entries = useRuforgeStore((s) => s.entries);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const musicEndlessFromIndex = useRuforgeStore((s) => s.musicEndlessFromIndex);

  const libraryAudio = useMemo(
    () => flattenGalleryScanToMediaFiles(entries).filter((f) => isAudioOnlyPath(f.path)),
    [entries],
  );

  const effectivePlaylist = useMemo(() => {
    if (!playingFile) return [];
    if (indexOfPath(folderAudioPlaylist, playingFile.path) >= 0) return folderAudioPlaylist;
    if (indexOfPath(libraryAudio, playingFile.path) >= 0) return libraryAudio;
    return [playingFile];
  }, [playingFile, folderAudioPlaylist, libraryAudio]);

  const playlistIndex = playingFile ? indexOfPath(effectivePlaylist, playingFile.path) : -1;

  const advanceLoopOpts = useMemo(
    () => musicAdvanceLoopOpts(loopMode, effectivePlaylist.length, musicEndlessFromIndex),
    [loopMode, effectivePlaylist.length, musicEndlessFromIndex],
  );

  return { libraryAudio, effectivePlaylist, playlistIndex, advanceLoopOpts };
}
