import { useEffect } from "react";
import {
  ensureMusicEndlessLookahead,
  MUSIC_ENDLESS_LOOKAHEAD,
  remainingQueueCount,
} from "@/components/music/musicEndlessNext";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "@/types";
import type { MiniQueue } from "./useMiniQueue";

/** Keeps the queue topped up with endless picks while the track plays. */
export function useMiniEndless(q: MiniQueue, playingFile: MediaFile | null, loopMode: LoopMode) {
  const {
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    libraryAudio,
    musicEndlessExtended,
    musicEndlessFromIndex,
    musicLikedKeys,
    sessionRecentKeysRef,
    setEffectivePlaylist,
    setMusicEndlessExtended,
    setMusicEndlessFromIndex,
  } = q;

  useEffect(() => {
    if (loopMode === "all") return;
    if (!playingFile) return;
    const remaining = remainingQueueCount(
      playlistIndex,
      effectivePlaylist.length,
      manualQueue.length,
    );
    if (remaining >= MUSIC_ENDLESS_LOOKAHEAD) return;

    const result = ensureMusicEndlessLookahead({
      libraryAudio,
      folderAudioPlaylist: effectivePlaylist,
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
    setEffectivePlaylist(result.folderAudioPlaylistAfter);
    setMusicEndlessExtended(true);
    setMusicEndlessFromIndex((prev) => prev ?? result.endlessFromIndex);
  }, [
    playingFile,
    playingFile?.path,
    playlistIndex,
    effectivePlaylist,
    effectivePlaylist.length,
    manualQueue.length,
    libraryAudio,
    musicEndlessExtended,
    musicEndlessFromIndex,
    musicLikedKeys,
    loopMode,
    sessionRecentKeysRef,
    setEffectivePlaylist,
    setMusicEndlessExtended,
    setMusicEndlessFromIndex,
  ]);
}
