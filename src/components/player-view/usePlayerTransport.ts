import { useCallback, useEffect, useState, type MutableRefObject, type RefObject } from "react";
import type { LoopMode } from "@/playbackLoopStorage";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { applyMediaOutputState } from "../../applyMediaOutputState";
import { writePlaybackPos } from "../../playbackStorage";
import type { PlayerCore, ShowCenterFeedback } from "./types";

export function usePlayerTransport(
  core: PlayerCore,
  opts: {
    containerRef: RefObject<HTMLDivElement | null>;
    volume: number;
    isMuted: boolean;
    loopMode: LoopMode;
    playbackSpeed: number;
    endFadeGainRef: MutableRefObject<number>;
    blockClickRef: MutableRefObject<boolean>;
    scrubGenerationRef: MutableRefObject<number>;
    applyVolumeToMedia: (vol: number, muted: boolean) => void;
    applyScrubPosition: (pos: number, opts?: { persist?: boolean }) => void;
    showCenterFeedback: ShowCenterFeedback;
    showSkip: (seconds: number) => void;
  },
) {
  const { file, audioDelegated, hostAudio, hostTime, mediaRef, syncPausedFromMedia, syncVideoBridgeTelemetry } = core;
  const {
    containerRef,
    volume,
    isMuted,
    loopMode,
    playbackSpeed,
    endFadeGainRef,
    blockClickRef,
    scrubGenerationRef,
    applyVolumeToMedia,
    applyScrubPosition,
    showCenterFeedback,
    showSkip,
  } = opts;
  const setVolume = useRuforgeStore((s) => s.setVolume);
  const setMuted = useRuforgeStore((s) => s.setMuted);
  const handlePopOutFromStore = useRuforgeStore((s) => s.handlePopOut);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Sync volume/mute/loop from store to <video> (store actions persist flat LS for MiniPlayer)
  useEffect(() => {
    if (audioDelegated) return;
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, volume * endFadeGainRef.current, isMuted);
    el.loop = loopMode === "one";
  }, [file.path, volume, isMuted, loopMode, audioDelegated, endFadeGainRef, mediaRef]);

  // Sync playback speed (preservesPitch reduces time-stretch artifacts when rate ≠ 1)
  useEffect(() => {
    if (audioDelegated) return;
    if (mediaRef.current) {
      mediaRef.current.preservesPitch = true;
      mediaRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed, audioDelegated, mediaRef]);

  // Fullscreen change listener
  useEffect(() => {
    const onFSChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFSChange);
    return () => document.removeEventListener("fullscreenchange", onFSChange);
  }, []);

  const togglePlay = useCallback(() => {
    if (blockClickRef.current) {
      blockClickRef.current = false;
      return;
    }
    if (audioDelegated && hostAudio) {
      const wasPaused = hostAudio.paused;
      hostAudio.togglePlay();
      showCenterFeedback(wasPaused ? { kind: "play" } : { kind: "pause" });
      if (!wasPaused) {
        writePlaybackPos(file.path, hostTime, hostAudio.duration);
      }
      return;
    }
    scrubGenerationRef.current += 1;
    const media = mediaRef.current;
    if (!media) return;
    if (media.paused) {
      applyMediaOutputState(media, volume * endFadeGainRef.current, isMuted);
      void media.play().catch(() => {});
      syncPausedFromMedia(false);
      showCenterFeedback({ kind: "play" });
    } else {
      media.pause();
      syncPausedFromMedia(true);
      showCenterFeedback({ kind: "pause" });
      writePlaybackPos(file.path, media.currentTime, media.duration);
    }
    syncVideoBridgeTelemetry();
  }, [file.path, volume, isMuted, audioDelegated, hostAudio, hostTime, showCenterFeedback, blockClickRef, endFadeGainRef, mediaRef, scrubGenerationRef]);

  const handleMediaCanPlay = useCallback((el: HTMLMediaElement) => {
    applyMediaOutputState(el, volume * endFadeGainRef.current, isMuted);
  }, [volume, isMuted, endFadeGainRef]);

  const skip = (seconds: number) => {
    if (audioDelegated && hostAudio) {
      hostAudio.skipBySeconds(seconds);
      showSkip(seconds);
      return;
    }
    const vid = mediaRef.current;
    if (!vid || !isFinite(vid.duration) || vid.duration <= 0) return;
    const next = Math.min(vid.duration, Math.max(0, vid.currentTime + seconds));
    applyScrubPosition(next / vid.duration, { persist: true });
    showSkip(seconds);
  };

  const changeVolume = (v: number) => {
    const clamped = Math.min(1, Math.max(0, v));
    const nextMuted = clamped > 0 ? false : isMuted;
    setVolume(clamped);
    if (clamped > 0 && isMuted) setMuted(false);
    applyVolumeToMedia(clamped, nextMuted);
    showCenterFeedback({
      kind: "volume",
      level: clamped,
      muted: nextMuted,
    });
  };

  const toggleMute = () => {
    const next = !useRuforgeStore.getState().isMuted;
    setMuted(next);
    applyVolumeToMedia(volume, next);
    showCenterFeedback({ kind: "volume", level: volume, muted: next });
  };

  const handleAuxClickMute = (e: React.MouseEvent) => {
    if (e.button !== 1) return;
    e.preventDefault();
    const nextMuted = !useRuforgeStore.getState().isMuted;
    setMuted(nextMuted);
    applyVolumeToMedia(volume, nextMuted);
    showCenterFeedback({ kind: "volume", level: volume, muted: nextMuted });
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      void containerRef.current.requestFullscreen();
    } else {
      void document.exitFullscreen();
    }
  };

  const handlePopOut = () => {
    if (audioDelegated && hostAudio) {
      writePlaybackPos(file.path, hostTime, hostAudio.duration);
      const wasPlaying = !hostAudio.paused;
      if (wasPlaying) hostAudio.togglePlay();
      void handlePopOutFromStore(hostTime, {
        paused: !wasPlaying,
        playbackSpeed: hostAudio.playbackSpeed,
      });
      return;
    }
    const media = mediaRef.current;
    if (media) {
      writePlaybackPos(file.path, media.currentTime, media.duration);
      const wasPlaying = !media.paused;
      media.pause();
      void handlePopOutFromStore(media.currentTime, {
        paused: !wasPlaying,
        playbackSpeed,
      });
      return;
    }
    void handlePopOutFromStore(0, { paused: true, playbackSpeed });
  };

  return {
    isFullscreen,
    togglePlay,
    handleMediaCanPlay,
    skip,
    changeVolume,
    toggleMute,
    handleAuxClickMute,
    toggleFullscreen,
    handlePopOut,
  };
}
