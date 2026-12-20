import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import { mediaSrc } from "@/lib/mediaSrc";
import { releaseAnalyserGraph } from "@/audioAnalyserGraph";
import { applyAudioOutputSink } from "@/audioOutputDevices";
import { isAudioOnlyPath } from "@/mediaKind";
import {
  beginListenSession,
  endListenSession,
  takePendingListenEndReason,
} from "@/lib/musicListenSession";
import { prefetchLoudnessProfile, primeVolumeLeveling } from "@/playback/loudness/volumeLeveler";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";
import { primaryArtist } from "../musicArtist";
import { musicTrackIdentityKey } from "../musicShelfDedup";
import type { CrossfadeAbortReason, PendingCrossfade } from "../musicCrossfade";
import type { CrossfadeRefs } from "./crossfadeRefs";

type PendingMusicResume = {
  currentTime: number;
  paused: boolean;
  playbackSpeed: number;
};

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  getSecondary: () => HTMLAudioElement | null;
  abortCrossfade: (reason?: CrossfadeAbortReason) => void;
  applyElOutput: (el: HTMLAudioElement | null, gain: number) => void;
  applyPrimaryOutput: () => void;
  peekNextForCrossfade: () => PendingCrossfade | null;
  pushSessionRecent: (file: MediaFile) => void;
  setPaused: (v: boolean) => void;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setAudioEl: (el: HTMLAudioElement | null) => void;
  lastPlaybackPersistRef: React.MutableRefObject<number>;
  playbackSpeed: number;
  mediaEpoch: number;
};

/** Loads the playing track into the primary element and applies any saved resume point. */
export function useMusicAudioSource({
  refs,
  getPrimary,
  getSecondary,
  abortCrossfade,
  applyElOutput,
  applyPrimaryOutput,
  peekNextForCrossfade,
  pushSessionRecent,
  setPaused,
  setCurrentTime,
  setDuration,
  setAudioEl,
  lastPlaybackPersistRef,
  playbackSpeed,
  mediaEpoch,
}: Params) {
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const musicPlayerResume = useRuforgeStore((s) => s.musicPlayerResume);
  const clearMusicPlayerResume = useRuforgeStore((s) => s.clearMusicPlayerResume);
  const activityOwner = useRuforgeStore((s) => s.activityOwner);
  const musicLikedKeys = useRuforgeStore((s) => s.musicLikedKeys);
  const { primaryPathRef, phaseRef, transitionFromPathRef, primaryGainRef } = refs;
  const pendingResumeRef = useRef<PendingMusicResume | null>(null);

  const applyPendingResume = useCallback((el: HTMLAudioElement) => {
    const pending = pendingResumeRef.current;
    if (!pending) return false;
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 0;
    const startAt =
      dur > 0
        ? Math.min(Math.max(0, pending.currentTime), dur)
        : Math.max(0, pending.currentTime);
    pendingResumeRef.current = null;
    el.currentTime = startAt;
    setCurrentTime(startAt);
    el.playbackRate = pending.playbackSpeed;
    if (!pending.paused) {
      void el.play()
        .then(() => setPaused(false))
        .catch(() => setPaused(true));
    } else {
      el.pause();
      setPaused(true);
    }
    return true;
  }, [setCurrentTime, setPaused]);

  const tryApplyPendingResume = useCallback(
    (el: HTMLAudioElement) => {
      if (!pendingResumeRef.current) return;
      if (el.readyState < HTMLMediaElement.HAVE_METADATA) return;
      applyPendingResume(el);
    },
    [applyPendingResume],
  );

  useLayoutEffect(() => {
    if (!playingFile || !isAudioOnlyPath(playingFile.path) || activityOwner) return;
    setCurrentTime(0);
    setDuration(0);
  }, [playingFile?.path, activityOwner, playingFile, setCurrentTime, setDuration]);

  useEffect(() => {
    const el = getPrimary();
    const secondary = getSecondary();
    if (!el) return;

    const isAudioEngineFile = !!playingFile && isAudioOnlyPath(playingFile.path);
    const engineActive = isAudioEngineFile && !activityOwner;

    if (!engineActive) {
      const explicitStop = !playingFile && !activityOwner;
      const switchedToVideo = !!playingFile && !isAudioOnlyPath(playingFile.path);

      abortCrossfade(activityOwner ? "handoff" : "stop");
      el.pause();
      releaseAnalyserGraph(el, true);
      secondary?.pause();
      if (secondary) releaseAnalyserGraph(secondary, true);

      if (explicitStop || switchedToVideo) {
        primaryPathRef.current = null;
        transitionFromPathRef.current = null;
        void endListenSession("abandoned_paused").catch(() => null);
        el.removeAttribute("src");
        el.load();
        if (secondary) {
          secondary.removeAttribute("src");
          secondary.load();
        }
        setCurrentTime(0);
        setDuration(0);
      }

      setPaused(true);
      return;
    }

    const path = playingFile.path;
    const src = mediaSrc(path);
    const needsLoad = primaryPathRef.current !== path;

    if (needsLoad) {
      lastPlaybackPersistRef.current = 0;
      if (phaseRef.current === "overlapping") {
        abortCrossfade("user-skip");
      } else {
        abortCrossfade("preload-cancel");
      }
      void (async () => {
        if (primaryPathRef.current) {
          await endListenSession(takePendingListenEndReason());
        }
        pushSessionRecent(playingFile);
        const key = musicTrackIdentityKey(playingFile, primaryArtist);
        await beginListenSession(playingFile, "main", {
          wasLiked: musicLikedKeys.includes(key),
        });
      })();

      el.pause();
      releaseAnalyserGraph(el, true);
      el.src = src;
      el.load();
      primaryPathRef.current = path;
      transitionFromPathRef.current = null;
      primaryGainRef.current = 1;
      setCurrentTime(0);
      setDuration(0);
      void applyAudioOutputSink(el);
      primeVolumeLeveling(el, path);
      applyElOutput(el, 1);
      setAudioEl(el);
      // Skipping ahead then finds its profile cached and starts leveled from the first sample.
      const upcoming = peekNextForCrossfade();
      if (upcoming?.fromResolve) prefetchLoudnessProfile(upcoming.file.path);
    }

    el.loop = loopMode === "one";
    el.playbackRate = playbackSpeed;

    const resume = musicPlayerResume;
    if (needsLoad) {
      if (resume) {
        pendingResumeRef.current = {
          currentTime: Math.max(0, resume.currentTime),
          paused: resume.paused,
          playbackSpeed: resume.playbackSpeed,
        };
        clearMusicPlayerResume();
      } else {
        pendingResumeRef.current = null;
      }

      const onResumeMetadata = () => {
        tryApplyPendingResume(el);
      };
      el.addEventListener("loadedmetadata", onResumeMetadata, { once: true });
      queueMicrotask(() => tryApplyPendingResume(el));

      if (!resume) {
        void el.play()
          .then(() => setPaused(false))
          .catch(() => setPaused(true));
      }
    } else {
      applyPrimaryOutput();
    }
  }, [
    playingFile?.path,
    musicPlayerResume,
    clearMusicPlayerResume,
    loopMode,
    playbackSpeed,
    pushSessionRecent,
    playingFile,
    musicLikedKeys,
    activityOwner,
    abortCrossfade,
    applyElOutput,
    applyPrimaryOutput,
    getPrimary,
    getSecondary,
    mediaEpoch,
    peekNextForCrossfade,
    tryApplyPendingResume,
    lastPlaybackPersistRef,
    phaseRef,
    primaryGainRef,
    primaryPathRef,
    setAudioEl,
    setCurrentTime,
    setDuration,
    setPaused,
    transitionFromPathRef,
  ]);

  return { tryApplyPendingResume };
}
