import { useCallback } from "react";
import { releaseAnalyserGraph } from "@/audioAnalyserGraph";
import { noteIslandSkipDir } from "@/lib/islandSkipDirection";
import { findByPath } from "@/lib/mediaPathMatch";
import {
  endListenSession,
  flushListenSessionAccum,
  setPendingListenEndReason,
} from "@/lib/musicListenSession";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import {
  resolveMusicNextTrack,
  resolveMusicPrevTrack,
  type MusicAdvanceLoopOpts,
} from "../musicAdvanceQueue";
import type { CrossfadeAbortReason, PendingCrossfade } from "../musicCrossfade";
import { elReady, type CrossfadeRefs } from "./crossfadeRefs";

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  getSecondary: () => HTMLAudioElement | null;
  abortCrossfade: (reason?: CrossfadeAbortReason) => void;
  commitCrossfade: (pending: PendingCrossfade) => Promise<boolean>;
  trySmartEndlessNext: () => boolean;
  isDraggingRef: React.MutableRefObject<boolean>;
  effectivePlaylist: MediaFile[];
  playlistIndex: number;
  advanceLoopOpts: MusicAdvanceLoopOpts;
  setCurrentTime: (t: number) => void;
  setPaused: (v: boolean) => void;
};

/** Prev, next and end-of-track advance over the manual queue and the effective playlist. */
export function useMusicQueueNav({
  refs,
  getPrimary,
  getSecondary,
  abortCrossfade,
  commitCrossfade,
  trySmartEndlessNext,
  isDraggingRef,
  effectivePlaylist,
  playlistIndex,
  advanceLoopOpts,
  setCurrentTime,
  setPaused,
}: Params) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const handlePlayFolderNeighbor = useRuforgeStore((s) => s.handlePlayFolderNeighbor);
  const manualQueue = useRuforgeStore((s) => s.manualQueue);
  const playingFromManualQueue = useRuforgeStore((s) => s.playingFromManualQueue);
  const manualQueueContextIndex = useRuforgeStore((s) => s.manualQueueContextIndex);
  const applyManualQueueAdvance = useRuforgeStore((s) => s.applyManualQueueAdvance);
  const clearManualQueuePlayingState = useRuforgeStore((s) => s.clearManualQueuePlayingState);
  const {
    phaseRef,
    pendingRef,
    secondaryReadyRef,
    transitionFromPathRef,
    outgoingElRef,
    primaryPathRef,
  } = refs;

  const skipPrev = useCallback(() => {
    if (!playingFile) return;
    const el = getPrimary();
    if (el && el.currentTime > 3) {
      if (phaseRef.current !== "idle") abortCrossfade("user-seek");
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }

    const prev = resolveMusicPrevTrack(
      {
        manualQueue,
        effectivePlaylist,
        playlistIndex,
        playingFromManualQueue,
        manualQueueContextIndex,
      },
      advanceLoopOpts,
    );

    if (prev) {
      abortCrossfade("user-skip");
      noteIslandSkipDir(-1);
      if (playingFromManualQueue) {
        clearManualQueuePlayingState();
      }
      setPendingListenEndReason("skipped");
      handlePlayFolderNeighbor(prev, { clearSessionLoop: true });
    }
  }, [
    playingFile,
    playlistIndex,
    effectivePlaylist,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    advanceLoopOpts,
    handlePlayFolderNeighbor,
    clearManualQueuePlayingState,
    getPrimary,
    abortCrossfade,
    phaseRef,
    setCurrentTime,
  ]);

  const skipNext = useCallback(() => {
    if (!playingFile) return;
    const advanceState = {
      manualQueue,
      effectivePlaylist,
      playlistIndex,
      playingFromManualQueue,
      manualQueueContextIndex,
    };

    const resolveFromLibrary = (path: string) => findByPath(effectivePlaylist, path);

    const result = resolveMusicNextTrack(advanceState, resolveFromLibrary, advanceLoopOpts);
    if (!result) return;

    abortCrossfade("user-skip");
    noteIslandSkipDir(1);
    if (result.playingFromManualQueue) {
      applyManualQueueAdvance(result.manualQueueContextIndex);
    } else {
      clearManualQueuePlayingState();
    }

    setPendingListenEndReason("skipped");
    handlePlayFolderNeighbor(result.file, { clearSessionLoop: true });
  }, [
    playingFile,
    playlistIndex,
    effectivePlaylist,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    advanceLoopOpts,
    handlePlayFolderNeighbor,
    applyManualQueueAdvance,
    clearManualQueuePlayingState,
    abortCrossfade,
  ]);

  const handleEnded = useCallback(async () => {
    isDraggingRef.current = false;
    if (phaseRef.current === "overlapping") {
      const outgoing = outgoingElRef.current;
      if (outgoing) {
        outgoing.pause();
        releaseAnalyserGraph(outgoing, true);
      }
      return;
    }
    if (phaseRef.current === "preloading" && pendingRef.current) {
      const pending = pendingRef.current;
      if (secondaryReadyRef.current || (getSecondary() && elReady(getSecondary()!))) {
        secondaryReadyRef.current = true;
        void commitCrossfade(pending);
        return;
      }
      abortCrossfade("preload-cancel");
    }

    if (loopMode === "one" || !playingFile) return;
    const fromPath = primaryPathRef.current ?? playingFile.path;
    if (transitionFromPathRef.current === fromPath) return;
    transitionFromPathRef.current = fromPath;
    abortCrossfade("preload-cancel");
    await flushListenSessionAccum(true);
    const advanceState = {
      manualQueue,
      effectivePlaylist,
      playlistIndex,
      playingFromManualQueue,
      manualQueueContextIndex,
    };

    const resolveFromPlaylist = (path: string) => findByPath(effectivePlaylist, path);
    const result = resolveMusicNextTrack(advanceState, resolveFromPlaylist, advanceLoopOpts);

    if (result) {
      await endListenSession("completed");
      noteIslandSkipDir(1);
      if (result.playingFromManualQueue) {
        applyManualQueueAdvance(result.manualQueueContextIndex);
      } else {
        clearManualQueuePlayingState();
      }
      setPendingListenEndReason("manual_switch");
      handlePlayFolderNeighbor(result.file);
      return;
    }

    if (loopMode === "all") {
      clearManualQueuePlayingState();
      setPaused(true);
      return;
    }

    await endListenSession("wall_endless_pick");
    if (!trySmartEndlessNext()) {
      clearManualQueuePlayingState();
      setPaused(true);
    }
  }, [
    loopMode,
    playingFile,
    playlistIndex,
    effectivePlaylist,
    manualQueue,
    playingFromManualQueue,
    manualQueueContextIndex,
    advanceLoopOpts,
    handlePlayFolderNeighbor,
    applyManualQueueAdvance,
    clearManualQueuePlayingState,
    trySmartEndlessNext,
    abortCrossfade,
    commitCrossfade,
    getSecondary,
    isDraggingRef,
    outgoingElRef,
    pendingRef,
    phaseRef,
    primaryPathRef,
    secondaryReadyRef,
    setPaused,
    transitionFromPathRef,
  ]);

  return { skipPrev, skipNext, handleEnded };
}
