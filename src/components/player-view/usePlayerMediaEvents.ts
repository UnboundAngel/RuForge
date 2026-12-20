import { useCallback, useEffect, useRef, type MutableRefObject } from "react";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { isAudioOnlyPath } from "../../mediaKind";
import { applyMediaOutputState } from "../../applyMediaOutputState";
import { readResumeSeconds, RESUME_REWIND_SEC, writePlaybackPos } from "../../playbackStorage";
import { onVideoWatchTick } from "../../lib/videoWatchActivity";
import type { PlayerCore } from "./types";

export function usePlayerMediaEvents(
  core: PlayerCore,
  opts: {
    isUserSeekingRef: MutableRefObject<boolean>;
    lastPlaybackPersistRef: MutableRefObject<number>;
    endFadeGainRef: MutableRefObject<number>;
    playbackSpeed: number;
    volume: number;
    isMuted: boolean;
  },
) {
  const {
    file,
    audioOnly,
    audioDelegated,
    mediaRef,
    durationRef,
    setProgress,
    setDuration,
    setCurrentTime,
    setBuffered,
    syncPausedFromMedia,
    syncVideoBridgeTelemetry,
  } = core;
  const { isUserSeekingRef, lastPlaybackPersistRef, endFadeGainRef, playbackSpeed, volume, isMuted } = opts;
  const playerResumeAt = useRuforgeStore((s) => s.playerResumeAt);
  const clearPlayerResumeAt = useRuforgeStore((s) => s.clearPlayerResumeAt);
  const progressRafRef = useRef<number | null>(null);
  /** Avoid re-seeking on repeat `loadedmetadata` while the same file keeps playing. */
  const resumeSeekAppliedPathRef = useRef<string | null>(null);

  useEffect(() => {
    lastPlaybackPersistRef.current = 0;
    resumeSeekAppliedPathRef.current = null;
  }, [file.path, lastPlaybackPersistRef]);

  useEffect(() => {
    return () => {
      if (progressRafRef.current != null) {
        cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    };
  }, []);

  const handleTimeUpdate = () => {
    if (isUserSeekingRef.current) return;
    if (progressRafRef.current != null) return;
    progressRafRef.current = requestAnimationFrame(() => {
      progressRafRef.current = null;
      if (isUserSeekingRef.current) return;
      const vid = mediaRef.current;
      if (!vid) return;

      if (!isAudioOnlyPath(file.path)) {
        onVideoWatchTick(playbackSpeed, !vid.paused);
      }

      syncPausedFromMedia(vid.paused);

      if (isFinite(vid.currentTime)) {
        setCurrentTime(vid.currentTime);
      }

      if (isFinite(vid.duration) && vid.duration > 0) {
        durationRef.current = vid.duration;
        setDuration(vid.duration);
        setProgress((vid.currentTime / vid.duration) * 100);
        if (vid.buffered.length > 0) {
          setBuffered((vid.buffered.end(vid.buffered.length - 1) / vid.duration) * 100);
        }
        const now = Date.now();
        if (now - lastPlaybackPersistRef.current > 4000) {
          lastPlaybackPersistRef.current = now;
          if (vid.currentTime > 0.5) {
            writePlaybackPos(file.path, vid.currentTime, vid.duration);
          }
        }
      }

      syncVideoBridgeTelemetry();
    });
  };

  // One resume path for every trigger: a store-requested start (library click, parked video) wins over the stored furthest point.
  const applyPendingResume = useCallback(
    (vid: HTMLMediaElement) => {
      if (audioDelegated) return;
      const dur = vid.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      if (resumeSeekAppliedPathRef.current === file.path) return;

      const pending = useRuforgeStore.getState().playerResumeAt;
      const hasPending = pending != null && Number.isFinite(pending) && pending > 0;
      const resume = hasPending
        ? Math.min(pending, dur)
        : audioOnly
          ? 0
          : readResumeSeconds(file.path, dur, { rewindSeconds: RESUME_REWIND_SEC });

      resumeSeekAppliedPathRef.current = file.path;
      if (hasPending) clearPlayerResumeAt();
      vid.currentTime = resume;
      setCurrentTime(resume);
      setProgress((resume / dur) * 100);
      syncVideoBridgeTelemetry();
    },
    [audioDelegated, audioOnly, file.path, clearPlayerResumeAt, setCurrentTime, setProgress, syncVideoBridgeTelemetry],
  );

  const handleLoadedMetadata = () => {
    if (isUserSeekingRef.current) return;
    const vid = mediaRef.current;
    if (!vid) return;
    syncPausedFromMedia(vid.paused);
    durationRef.current = vid.duration;
    setDuration(vid.duration);
    applyMediaOutputState(vid, volume * endFadeGainRef.current, isMuted);
    vid.preservesPitch = true;
    vid.playbackRate = playbackSpeed;
    // `autoPlay` waits until the browser judges it can play through, a visible late start; play() starts on the next frames.
    if (vid.paused && !vid.ended) void vid.play().catch(() => {});

    applyPendingResume(vid);
  };

  // Some files report no duration at loadedmetadata; the resume would be skipped for good without this retry.
  const handleDurationChange = () => {
    const vid = mediaRef.current;
    if (vid) applyPendingResume(vid);
  };

  useEffect(() => {
    if (audioDelegated) return;
    if (playerResumeAt == null || !Number.isFinite(playerResumeAt) || playerResumeAt <= 0) {
      return;
    }
    resumeSeekAppliedPathRef.current = null;
    // Not loaded yet: loadedmetadata / durationchange pick the pending value up from the store.
    const vid = mediaRef.current;
    if (vid) applyPendingResume(vid);
  }, [playerResumeAt, audioDelegated, mediaRef, applyPendingResume]);

  return { handleTimeUpdate, handleLoadedMetadata, handleDurationChange };
}
