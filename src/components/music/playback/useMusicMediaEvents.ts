import { useEffect } from "react";
import {
  onListenTimeUpdateTick,
  pauseListenAccumulator,
} from "@/lib/musicListenSession";
import { writeMusicPlaybackSession } from "@/lib/musicPlaybackSessionStorage";
import type { MediaFile } from "@/types";
import type { CrossfadeRefs } from "./crossfadeRefs";

type Params = {
  refs: CrossfadeRefs;
  getPrimary: () => HTMLAudioElement | null;
  handleEnded: () => Promise<void>;
  armOrTickCrossfade: () => void;
  tryApplyPendingResume: (el: HTMLAudioElement) => void;
  isDraggingRef: React.MutableRefObject<boolean>;
  lastPlaybackPersistRef: React.MutableRefObject<number>;
  playingFileRef: React.MutableRefObject<MediaFile | null>;
  playbackSpeedRef: React.MutableRefObject<number>;
  primaryIsA: boolean;
  playingPath: string | undefined;
  setCurrentTime: (t: number) => void;
  setDuration: (d: number) => void;
  setPaused: (v: boolean) => void;
  stopRampLoop: () => void;
  cancelVolumeRamp: () => void;
};

/** Wires the primary element's events to React state and persists the playback session. */
export function useMusicMediaEvents({
  refs,
  getPrimary,
  handleEnded,
  armOrTickCrossfade,
  tryApplyPendingResume,
  isDraggingRef,
  lastPlaybackPersistRef,
  playingFileRef,
  playbackSpeedRef,
  primaryIsA,
  playingPath,
  setCurrentTime,
  setDuration,
  setPaused,
  stopRampLoop,
  cancelVolumeRamp,
}: Params) {
  const { phaseRef, outgoingElRef } = refs;

  useEffect(() => {
    const el = getPrimary();
    if (!el) return;

    const writeSessionFromMedia = (media: HTMLAudioElement, pausedNow: boolean) => {
      const file = playingFileRef.current;
      if (!file) return;
      writeMusicPlaybackSession({
        path: file.path,
        paused: pausedNow,
        currentTime: media.currentTime,
        playbackSpeed: playbackSpeedRef.current,
      });
    };

    const persistPlaybackSnapshot = (media: HTMLAudioElement, pausedNow: boolean) => {
      const file = playingFileRef.current;
      if (!file || !Number.isFinite(media.duration) || media.duration <= 0) return;
      if (pausedNow) {
        writeSessionFromMedia(media, true);
        return;
      }
      const now = Date.now();
      if (now - lastPlaybackPersistRef.current <= 4000) return;
      lastPlaybackPersistRef.current = now;
      const t = media.currentTime;
      if (t <= 0.5) return;
      writeSessionFromMedia(media, false);
    };

    const onTimeUpdate = (ev: Event) => {
      if (ev.target !== el || el !== getPrimary()) return;
      if (!isDraggingRef.current) setCurrentTime(el.currentTime);
      if (!el.paused && playingFileRef.current) {
        void onListenTimeUpdateTick();
        persistPlaybackSnapshot(el, false);
      } else {
        pauseListenAccumulator();
      }
      armOrTickCrossfade();
    };

    const onLoadedMetadata = () => {
      setDuration(el.duration);
      tryApplyPendingResume(el);
    };
    const onPlay = () => {
      setPaused(false);
      persistPlaybackSnapshot(el, false);
    };
    const onPause = () => {
      if (phaseRef.current === "overlapping" && outgoingElRef.current && !outgoingElRef.current.paused) {
        return;
      }
      setPaused(true);
      persistPlaybackSnapshot(el, true);
    };
    const onEnded = () => {
      void handleEnded();
    };

    el.addEventListener("timeupdate", onTimeUpdate);
    el.addEventListener("loadedmetadata", onLoadedMetadata);
    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);

    return () => {
      el.removeEventListener("timeupdate", onTimeUpdate);
      el.removeEventListener("loadedmetadata", onLoadedMetadata);
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, [
    getPrimary,
    handleEnded,
    armOrTickCrossfade,
    primaryIsA,
    playingPath,
    tryApplyPendingResume,
    isDraggingRef,
    lastPlaybackPersistRef,
    outgoingElRef,
    phaseRef,
    playbackSpeedRef,
    playingFileRef,
    setCurrentTime,
    setDuration,
    setPaused,
  ]);

  useEffect(() => {
    const flushSession = () => {
      const file = playingFileRef.current;
      const media = getPrimary();
      if (!file || !media) return;
      writeMusicPlaybackSession({
        path: file.path,
        paused: media.paused,
        currentTime: media.currentTime,
        playbackSpeed: playbackSpeedRef.current,
      });
    };
    window.addEventListener("pagehide", flushSession);
    window.addEventListener("beforeunload", flushSession);
    return () => {
      window.removeEventListener("pagehide", flushSession);
      window.removeEventListener("beforeunload", flushSession);
      stopRampLoop();
      cancelVolumeRamp();
    };
  }, [getPrimary, stopRampLoop, cancelVolumeRamp, playbackSpeedRef, playingFileRef]);
}
