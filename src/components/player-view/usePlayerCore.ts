import { useState, useRef, useEffect, useLayoutEffect, useCallback, useImperativeHandle, type ForwardedRef } from "react";
import type { MediaFile } from "../../types";
import { isAudioOnlyPath } from "../../mediaKind";
import { shouldPlayerOwnBridge } from "../../playback/bridgeArbitration";
import { registerPlaybackMediaElement } from "@/lib/playbackMediaElement";
import {
  getMainPlaybackBridge,
  getMainPlaybackBridgeOwner,
  patchMainPlaybackBridgeTelemetry,
  publishMainPlaybackBridge,
} from "@/lib/mainPlaybackBridge";
import { useOptionalMainAudioCurrentTime, useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import type { PlayerViewHandle } from "../PlayerView";
import type { PlayerCore } from "./types";

export function usePlayerCore(file: MediaFile, ref: ForwardedRef<PlayerViewHandle>): PlayerCore {
  const hostAudio = useOptionalMainAudioPlayback();
  const hostTime = useOptionalMainAudioCurrentTime() ?? 0;
  const audioOnly = isAudioOnlyPath(file.path);
  const audioDelegated = audioOnly && hostAudio != null;
  const bridgeActive = shouldPlayerOwnBridge(file);
  const registerVideoMediaIfActive = useCallback(
    (el: HTMLMediaElement | null) => {
      if (!bridgeActive || audioOnly) return;
      if (el) registerPlaybackMediaElement("player-video", el);
    },
    [bridgeActive, audioOnly],
  );
  const mediaRef = useRef<HTMLMediaElement>(null);

  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const isPausedRef = useRef(false);
  const durationRef = useRef(0);
  const togglePlayRef = useRef<() => void>(() => {});
  const seekToTimeRef = useRef<(t: number) => void>(() => {});
  const beginScrubRef = useRef<() => void>(() => {});
  const releaseScrubRef = useRef<(seconds: number) => void>(() => {});
  useImperativeHandle(ref, () => ({
    getCurrentTime: () =>
      audioDelegated && hostAudio
        ? hostTime
        : mediaRef.current?.currentTime ?? 0,
    getIsPaused: () =>
      audioDelegated && hostAudio
        ? hostAudio.paused
        : mediaRef.current?.paused ?? true,
  }));

  const syncPausedFromMedia = (paused: boolean) => {
    if (isPausedRef.current === paused) return;
    isPausedRef.current = paused;
    setIsPaused(paused);
  };

  const syncVideoBridgeTelemetry = () => {
    if (audioOnly || !shouldPlayerOwnBridge(file)) return;
    const vid = mediaRef.current;
    if (!vid) return;
    const dur =
      isFinite(vid.duration) && vid.duration > 0
        ? vid.duration
        : durationRef.current;
    const telemetry = {
      paused: vid.paused,
      currentTime: vid.currentTime,
      duration: dur,
    };
    if (
      getMainPlaybackBridge() &&
      getMainPlaybackBridgeOwner() === "player-video"
    ) {
      patchMainPlaybackBridgeTelemetry("player-video", telemetry);
      return;
    }
    publishMainPlaybackBridge("player-video", {
      ...telemetry,
      togglePlay: () => togglePlayRef.current(),
      seek: (seconds: number) => seekToTimeRef.current(seconds),
      beginScrub: () => beginScrubRef.current(),
      releaseScrub: (seconds: number) => releaseScrubRef.current(seconds),
    });
  };

  const bindVideoRef = useCallback(
    (node: HTMLVideoElement | null) => {
      (mediaRef as React.MutableRefObject<HTMLVideoElement | null>).current = node;
      registerVideoMediaIfActive(node);
    },
    [registerVideoMediaIfActive],
  );

  useLayoutEffect(() => {
    if (!bridgeActive || audioOnly) {
      registerPlaybackMediaElement("player-video", null);
      return;
    }
    registerVideoMediaIfActive(mediaRef.current);
    return () => registerPlaybackMediaElement("player-video", null);
  }, [bridgeActive, audioOnly, file.path, registerVideoMediaIfActive]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  return {
    file,
    audioOnly,
    audioDelegated,
    hostAudio,
    hostTime,
    bridgeActive,
    mediaRef,
    durationRef,
    togglePlayRef,
    seekToTimeRef,
    beginScrubRef,
    releaseScrubRef,
    progress,
    duration,
    currentTime,
    buffered,
    isPaused,
    setProgress,
    setDuration,
    setCurrentTime,
    setBuffered,
    setIsPaused,
    syncPausedFromMedia,
    syncVideoBridgeTelemetry,
    registerVideoMediaIfActive,
    bindVideoRef,
  };
}
