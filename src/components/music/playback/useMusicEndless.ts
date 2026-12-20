import { useCallback, useEffect } from "react";
import { noteIslandSkipDir } from "@/lib/islandSkipDirection";
import { setPendingListenEndReason } from "@/lib/musicListenSession";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import {
  ensureMusicEndlessLookahead,
  MUSIC_ENDLESS_LOOKAHEAD,
  remainingQueueCount,
  resolveMusicEndlessNext,
} from "../musicEndlessNext";

type Params = {
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  libraryAudio: MediaFile[];
  sessionRecentKeysRef: React.MutableRefObject<string[]>;
};

export function useMusicEndless({
  effectivePlaylist,
  playlistIndex,
  libraryAudio,
  sessionRecentKeysRef,
}: Params) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const folderAudioPlaylist = useRuforgeStore((s) => s.folderAudioPlaylist);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const handlePlayFolderNeighbor = useRuforgeStore((s) => s.handlePlayFolderNeighbor);
  const manualQueue = useRuforgeStore((s) => s.manualQueue);
  const navMode = useRuforgeStore((s) => s.navMode);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const musicEndlessExtended = useRuforgeStore((s) => s.musicEndlessExtended);
  const musicEndlessFromIndex = useRuforgeStore((s) => s.musicEndlessFromIndex);
  const applyMusicEndlessAdvance = useRuforgeStore((s) => s.applyMusicEndlessAdvance);

  useEffect(() => {
    if (navMode !== "music" || !playingFile) return;
    if (loopMode === "all") return;
    const remaining = remainingQueueCount(
      playlistIndex,
      effectivePlaylist.length,
      manualQueue.length,
    );
    if (remaining >= MUSIC_ENDLESS_LOOKAHEAD) return;

    const result = ensureMusicEndlessLookahead({
      libraryAudio,
      folderAudioPlaylist,
      current: playingFile,
      endlessExtended: musicEndlessExtended,
      endlessFromIndex: musicEndlessFromIndex,
      effectivePlaylist,
      playlistIndex,
      manualQueueLength: manualQueue.length,
      likedKeys: musicLikedKeys,
      sessionRecentKeys: sessionRecentKeysRef.current,
      lookahead: MUSIC_ENDLESS_LOOKAHEAD,
    });
    if (!result) return;
    applyMusicEndlessAdvance(result.folderAudioPlaylistAfter, result.endlessFromIndex);
  }, [
    navMode,
    playingFile,
    playingFile?.path,
    playlistIndex,
    effectivePlaylist.length,
    manualQueue.length,
    libraryAudio,
    folderAudioPlaylist,
    musicEndlessExtended,
    musicEndlessFromIndex,
    effectivePlaylist,
    musicLikedKeys,
    loopMode,
    applyMusicEndlessAdvance,
    sessionRecentKeysRef,
  ]);

  const trySmartEndlessNext = useCallback((): boolean => {
    if (navMode !== "music" || !playingFile) return false;
    if (loopMode === "all") return false;

    const result = resolveMusicEndlessNext({
      libraryAudio,
      folderAudioPlaylist,
      current: playingFile,
      endlessExtended: musicEndlessExtended,
      endlessFromIndex: musicEndlessFromIndex,
      effectivePlaylist,
      likedKeys: musicLikedKeys,
      sessionRecentKeys: sessionRecentKeysRef.current,
    });
    if (!result) return false;

    applyMusicEndlessAdvance(result.folderAudioPlaylistAfter, result.endlessFromIndex);
    noteIslandSkipDir(1);
    setPendingListenEndReason("manual_switch");
    handlePlayFolderNeighbor(result.next, { clearSessionLoop: true });
    return true;
  }, [
    navMode,
    playingFile,
    libraryAudio,
    folderAudioPlaylist,
    musicEndlessExtended,
    musicEndlessFromIndex,
    musicLikedKeys,
    effectivePlaylist,
    loopMode,
    applyMusicEndlessAdvance,
    handlePlayFolderNeighbor,
    sessionRecentKeysRef,
  ]);

  return { trySmartEndlessNext };
}
