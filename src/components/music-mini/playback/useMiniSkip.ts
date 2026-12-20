import { useCallback } from "react";
import {
  resolveMusicNextTrack,
  resolveMusicPrevTrack,
  type MusicAdvanceState,
} from "@/components/music/musicAdvanceQueue";
import { endListenSession, setPendingListenEndReason } from "@/lib/musicListenSession";
import type { MiniLoadFile } from "./miniPlaybackHelpers";
import type { MiniQueue } from "./useMiniQueue";

export function useMiniSkip(
  q: MiniQueue,
  audioRef: React.RefObject<HTMLAudioElement | null>,
  loadFile: MiniLoadFile,
  setCurrentTime: (t: number) => void,
) {
  const {
    effectivePlaylist,
    playlistIndex,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    advanceLoopOpts,
    resolveFromPlaylist,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
    setPlaylistIndex,
  } = q;

  const skipNext = useCallback(() => {
    const el = audioRef.current;
    const shouldPause = el?.paused ?? true;
    const state: MusicAdvanceState = {
      manualQueue,
      effectivePlaylist,
      playlistIndex,
      playingFromManualQueue,
      manualQueueContextIndex,
    };
    const result = resolveMusicNextTrack(state, resolveFromPlaylist, advanceLoopOpts);
    if (!result) return;
    setManualQueue(result.manualQueueAfter);
    setPlayingFromManualQueue(result.playingFromManualQueue);
    setManualQueueContextIndex(result.manualQueueContextIndex);
    const nextIdx = result.playingFromManualQueue
      ? playlistIndex
      : effectivePlaylist.findIndex((f) => f.path === result.file.path);
    if (!result.playingFromManualQueue && nextIdx >= 0) setPlaylistIndex(nextIdx);
    void (async () => {
      await endListenSession("skipped");
      setPendingListenEndReason("manual_switch");
      loadFile(result.file, 0, shouldPause, el?.playbackRate ?? 1, "next", {
      playingFromManualQueue: result.playingFromManualQueue,
      manualQueue: result.manualQueueAfter,
      manualQueueContextIndex: result.manualQueueContextIndex,
      playlistIndex: nextIdx >= 0 ? nextIdx : playlistIndex,
    });
    })();
  }, [
    manualQueue,
    effectivePlaylist,
    playlistIndex,
    playingFromManualQueue,
    manualQueueContextIndex,
    loadFile,
    resolveFromPlaylist,
    advanceLoopOpts,
    audioRef,
    setManualQueue,
    setPlayingFromManualQueue,
    setManualQueueContextIndex,
    setPlaylistIndex,
  ]);

  const skipPrev = useCallback(() => {
    const el = audioRef.current;
    const shouldPause = el?.paused ?? true;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const state: MusicAdvanceState = {
      manualQueue,
      effectivePlaylist,
      playlistIndex,
      playingFromManualQueue,
      manualQueueContextIndex,
    };
    const prev = resolveMusicPrevTrack(state, advanceLoopOpts);
    if (!prev) return;
    setPlayingFromManualQueue(false);
    const prevIdx = effectivePlaylist.findIndex((f) => f.path === prev.path);
    if (prevIdx >= 0) setPlaylistIndex(prevIdx);
    loadFile(prev, 0, shouldPause, el?.playbackRate ?? 1, "prev", {
      playingFromManualQueue: false,
      manualQueue,
      manualQueueContextIndex,
      playlistIndex: prevIdx >= 0 ? prevIdx : playlistIndex,
    });
  }, [
    manualQueue,
    effectivePlaylist,
    playlistIndex,
    playingFromManualQueue,
    manualQueueContextIndex,
    loadFile,
    advanceLoopOpts,
    audioRef,
    setCurrentTime,
    setPlayingFromManualQueue,
    setPlaylistIndex,
  ]);

  return { skipNext, skipPrev };
}
