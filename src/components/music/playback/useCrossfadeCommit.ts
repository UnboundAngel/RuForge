import { useCallback } from "react";
import { mediaSrc } from "@/lib/mediaSrc";
import {
  reconnectAnalyserPlaybackRoute,
  releaseAnalyserGraph,
  setAnalyserFadeCompanion,
} from "@/audioAnalyserGraph";
import { applyAudioOutputSink } from "@/audioOutputDevices";
import {
  beginListenSession,
  endListenSession,
  flushListenSessionAccum,
  setPendingListenEndReason,
} from "@/lib/musicListenSession";
import type { LoopMode } from "@/playbackLoopStorage";
import { primeVolumeLeveling } from "@/playback/loudness/volumeLeveler";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { primaryArtist } from "../musicArtist";
import { musicTrackIdentityKey } from "../musicShelfDedup";
import {
  musicCrossfadeArmWindowBlown,
  musicCrossfadeEffectiveSec,
  musicCrossfadeEligible,
  type CrossfadeAbortReason,
  type PendingCrossfade,
} from "../musicCrossfade";
import { MUSIC_CROSSFADE_PRELOAD_LEAD_SEC } from "../musicCrossfadeStorage";
import { elReady, type CrossfadeRefs } from "./crossfadeRefs";

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  getSecondary: () => HTMLAudioElement | null;
  applyElOutput: (el: HTMLAudioElement | null, gain: number) => void;
  abortCrossfade: (reason?: CrossfadeAbortReason) => void;
  startRampLoop: () => void;
  pushSessionRecent: (file: MediaFile) => void;
  peekNextForCrossfade: () => PendingCrossfade | null;
  setPrimaryIsA: (v: boolean) => void;
  setAudioEl: (el: HTMLAudioElement | null) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  playingFileRef: React.MutableRefObject<MediaFile | null>;
  loopModeRef: React.MutableRefObject<LoopMode>;
  crossfadeSecRef: React.MutableRefObject<number>;
  playbackSpeedRef: React.MutableRefObject<number>;
  musicLikedKeysRef: React.MutableRefObject<string[]>;
};

export function useCrossfadeCommit({
  refs,
  getPrimary,
  getSecondary,
  applyElOutput,
  abortCrossfade,
  startRampLoop,
  pushSessionRecent,
  peekNextForCrossfade,
  setPrimaryIsA,
  setAudioEl,
  setCurrentTime,
  setDuration,
  playingFileRef,
  loopModeRef,
  crossfadeSecRef,
  playbackSpeedRef,
  musicLikedKeysRef,
}: Params) {
  const handlePlayFolderNeighbor = useRuforgeStore((s) => s.handlePlayFolderNeighbor);
  const applyManualQueueAdvance = useRuforgeStore((s) => s.applyManualQueueAdvance);
  const clearManualQueuePlayingState = useRuforgeStore((s) => s.clearManualQueuePlayingState);
  const applyMusicEndlessAdvance = useRuforgeStore((s) => s.applyMusicEndlessAdvance);
  const {
    primaryPathRef,
    primaryIsARef,
    phaseRef,
    pendingRef,
    generationRef,
    committingRef,
    transitionFromPathRef,
    secondaryReadyRef,
    primaryGainRef,
    secondaryGainRef,
    rampStartMsRef,
    outgoingElRef,
  } = refs;

  const resolvePrimaryDuration = useCallback((primary: HTMLAudioElement): number => {
    if (Number.isFinite(primary.duration) && primary.duration > 0) return primary.duration;
    const fromFile = playingFileRef.current?.duration;
    if (typeof fromFile === "number" && Number.isFinite(fromFile) && fromFile > 0) {
      return fromFile;
    }
    return 0;
  }, [playingFileRef]);

  const commitCrossfade = useCallback(
    async (pending: PendingCrossfade) => {
      if (committingRef.current || phaseRef.current === "overlapping") return false;
      const fromPath = primaryPathRef.current;
      if (fromPath && transitionFromPathRef.current === fromPath) return false;
      const outgoing = getPrimary();
      const incoming = getSecondary();
      if (!outgoing || !incoming || !elReady(incoming)) return false;

      committingRef.current = true;
      phaseRef.current = "overlapping";
      if (fromPath) transitionFromPathRef.current = fromPath;

      try {
        await flushListenSessionAccum(true);
        await endListenSession("completed");

        if (pending.fromResolve) {
          if (pending.fromResolve.playingFromManualQueue) {
            applyManualQueueAdvance(pending.fromResolve.manualQueueContextIndex);
          } else {
            clearManualQueuePlayingState();
          }
        } else if (pending.fromEndless) {
          clearManualQueuePlayingState();
          applyMusicEndlessAdvance(
            pending.fromEndless.folderAudioPlaylistAfter,
            pending.fromEndless.endlessFromIndex,
          );
        }

        outgoingElRef.current = outgoing;
        setAnalyserFadeCompanion(outgoing);
        primaryIsARef.current = !primaryIsARef.current;
        setPrimaryIsA(primaryIsARef.current);
        primaryPathRef.current = pending.file.path;
        primaryGainRef.current = 0;
        secondaryGainRef.current = 1;
        applyElOutput(incoming, 0);
        applyElOutput(outgoing, 1);
        reconnectAnalyserPlaybackRoute(outgoing);

        pendingRef.current = pending;
        rampStartMsRef.current = performance.now();
        setAudioEl(incoming);
        setCurrentTime(incoming.currentTime);
        setDuration(Number.isFinite(incoming.duration) ? incoming.duration : 0);

        pushSessionRecent(pending.file);
        const key = musicTrackIdentityKey(pending.file, primaryArtist);
        void beginListenSession(pending.file, "main", {
          wasLiked: musicLikedKeysRef.current.includes(key),
        });

        void incoming.play().catch(() => {});

        setPendingListenEndReason("manual_switch");
        handlePlayFolderNeighbor(pending.file);
        startRampLoop();
        return true;
      } finally {
        committingRef.current = false;
      }
    },
    [
      applyElOutput,
      applyManualQueueAdvance,
      applyMusicEndlessAdvance,
      clearManualQueuePlayingState,
      getPrimary,
      getSecondary,
      handlePlayFolderNeighbor,
      pushSessionRecent,
      startRampLoop,
      committingRef,
      musicLikedKeysRef,
      outgoingElRef,
      pendingRef,
      phaseRef,
      primaryGainRef,
      primaryIsARef,
      primaryPathRef,
      rampStartMsRef,
      secondaryGainRef,
      setAudioEl,
      setCurrentTime,
      setDuration,
      setPrimaryIsA,
      transitionFromPathRef,
    ],
  );

  const armOrTickCrossfade = useCallback(() => {
    const primary = getPrimary();
    if (!primary || primary.paused) return;
    if (phaseRef.current === "overlapping") return;

    const fromPath = primaryPathRef.current;
    if (fromPath && transitionFromPathRef.current === fromPath) return;

    const configuredFade = crossfadeSecRef.current;
    const dur = resolvePrimaryDuration(primary);
    if (
      !musicCrossfadeEligible(dur, configuredFade, loopModeRef.current === "one")
    ) {
      if (phaseRef.current === "preloading") abortCrossfade("preload-cancel");
      return;
    }

    const fadeSec = musicCrossfadeEffectiveSec(dur, configuredFade);
    if (fadeSec <= 0) {
      if (phaseRef.current === "preloading") abortCrossfade("preload-cancel");
      return;
    }

    const remaining = dur - primary.currentTime;
    const armAt = fadeSec + MUSIC_CROSSFADE_PRELOAD_LEAD_SEC;

    if (remaining > armAt) {
      if (phaseRef.current === "preloading") abortCrossfade("preload-cancel");
      return;
    }

    if (phaseRef.current === "idle") {
      if (musicCrossfadeArmWindowBlown(remaining, fadeSec)) {
        return;
      }
      const pending = peekNextForCrossfade();
      if (!pending) return;
      const sec = getSecondary();
      if (!sec) return;
      generationRef.current += 1;
      pending.generation = generationRef.current;
      pending.fadeSec = fadeSec;
      pendingRef.current = pending;
      phaseRef.current = "preloading";
      secondaryReadyRef.current = false;
      sec.pause();
      releaseAnalyserGraph(sec, true);
      sec.src = mediaSrc(pending.file.path);
      sec.loop = false;
      sec.playbackRate = playbackSpeedRef.current;
      sec.load();
      void applyAudioOutputSink(sec);
      primeVolumeLeveling(sec, pending.file.path);
      applyElOutput(sec, 0);
      const markReady = () => {
        if (pendingRef.current?.generation !== pending.generation) return;
        if (elReady(sec)) secondaryReadyRef.current = true;
      };
      sec.addEventListener("canplay", markReady, { once: true });
      sec.addEventListener("canplaythrough", markReady, { once: true });
    }

    if (remaining > fadeSec) return;
    if (committingRef.current) return;

    const pending = pendingRef.current;
    if (!pending) return;
    const sec = getSecondary();
    if (!sec) return;

    if (elReady(sec) || secondaryReadyRef.current) {
      secondaryReadyRef.current = true;
      void commitCrossfade(pending);
    }
  }, [
    abortCrossfade,
    applyElOutput,
    commitCrossfade,
    getPrimary,
    getSecondary,
    peekNextForCrossfade,
    resolvePrimaryDuration,
    committingRef,
    crossfadeSecRef,
    generationRef,
    loopModeRef,
    pendingRef,
    phaseRef,
    playbackSpeedRef,
    primaryPathRef,
    secondaryReadyRef,
    transitionFromPathRef,
  ]);

  return { commitCrossfade, armOrTickCrossfade };
}
