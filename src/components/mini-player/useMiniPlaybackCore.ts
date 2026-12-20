import { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import { isAudioOnlyPath } from "@/mediaKind";
import { useActivityHandoffSync } from "@/hooks/useActivityHandoffSync";
import { usePopOutSound } from "@/playback/usePopOutSound";
import type { usePlayerCenterFeedback } from "@/components/player/usePlayerCenterFeedback";
import type { useSkipFlash } from "@/components/player/useSkipFlash";
import {
  readResumeSeconds,
  RESUME_REWIND_SEC,
  writePlaybackPos,
} from "@/playbackStorage";
import {
  type LoopMode,
  cycleLoopMode,
  readLoopModeForPath,
  resolveLoopModeForPlay,
  writeLoopModeForPath,
} from "@/playbackLoopStorage";
import { readInitialPlayerLoopModeFromLs, writePlayerLoopModeToLs } from "@/store/types";
import { readPlaybackSpeed, writePlaybackSpeed } from "@/playbackSpeedStorage";
import type { MediaFile } from "@/types";

export type MiniPlaybackCore = ReturnType<typeof useMiniPlaybackCore>;

export function useMiniPlaybackCore({
  showCenterFeedback,
  showSkip,
}: {
  showCenterFeedback: ReturnType<typeof usePlayerCenterFeedback>["showFeedback"];
  showSkip: ReturnType<typeof useSkipFlash>["showSkip"];
}) {
  const [playingFile, setPlayingFile] = useState<MediaFile | null>(null);
  const coverArtSrc = playingFile?.thumbnailPath ?? playingFile?.ruforgePosterPath;
  const playingAudioOnly = Boolean(playingFile && isAudioOnlyPath(playingFile.path));

  const [isPaused, setIsPaused] = useState(false);
  const endFadeGainRef = useRef(1);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [scrubPreviewRatio, setScrubPreviewRatio] = useState<number | null>(null);
  const [loopMode, setLoopMode] = useState<LoopMode>(() => readInitialPlayerLoopModeFromLs());

  const [volumeLabel, setVolumeLabel] = useState(() => {
    const saved = localStorage.getItem("miniplayer-volume");
    return saved ? Math.round(parseFloat(saved) * 100) : 100;
  });
  const [isMuted, setIsMuted] = useState(false);
  const mediaRef = useRef<HTMLMediaElement>(null);
  usePopOutSound(mediaRef, playingFile);
  useActivityHandoffSync("video-mini", mediaRef, playingFile);
  /** Tracks which file path the mounted media element belongs to (after layout). */
  const mediaPathRef = useRef<string | null>(null);
  /** When set, next `loadedmetadata` on the main media element uses this instead of `readResumeSeconds`. */
  const playInMiniStartTimeRef = useRef<number | null>(null);
  const handoffPausedRef = useRef(false);
  /** Avoid re-seeking on repeat `loadedmetadata` while the same file keeps playing. */
  const resumeSeekAppliedPathRef = useRef<string | null>(null);
  const wasPlayingBeforeScrubRef = useRef(false);
  /** Blocks `timeupdate` from snapping the scrub thumb while a seek is in flight. */
  const isUserSeekingRef = useRef(false);
  const lastPlaybackPersistRef = useRef(0);
  const progressRafRef = useRef<number | null>(null);
  const [playbackSpeed, setPlaybackSpeedState] = useState(() => readPlaybackSpeed());
  const setPlaybackSpeed = (speed: number) => {
    writePlaybackSpeed(speed);
    setPlaybackSpeedState(speed);
  };
  const blockClickRef = useRef(false);
  const videoSurfaceRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, (volumeLabel / 100) * endFadeGainRef.current, isMuted);
  }, [playingFile, volumeLabel, isMuted]);

  useEffect(() => {
    return () => {
      if (progressRafRef.current != null) {
        cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    };
  }, []);

  const savePlaybackPos = () => {
    if (mediaRef.current && playingFile) {
      const t = mediaRef.current.currentTime;
      const d = mediaRef.current.duration;
      if (Number.isFinite(d) && d > 0 && t > 0.5) {
        writePlaybackPos(playingFile.path, t, d);
      }
    }
  };

  useEffect(() => {
    lastPlaybackPersistRef.current = 0;
    resumeSeekAppliedPathRef.current = null;
    if (mediaRef.current) {
      mediaRef.current.preservesPitch = true;
      mediaRef.current.playbackRate = playbackSpeed;
    }
  }, [playingFile?.path, playbackSpeed]);

  useLayoutEffect(() => {
    mediaPathRef.current = playingFile?.path ?? null;
  }, [playingFile?.path]);

  useLayoutEffect(() => {
    setDuration(0);
    setProgress(0);
    setBuffered(0);
    setScrubPreviewRatio(null);
    isUserSeekingRef.current = false;
    const handoffTime = playInMiniStartTimeRef.current;
    setCurrentTime(handoffTime !== null ? handoffTime : 0);
  }, [playingFile?.path]);

  const hasPlayingFile = Boolean(playingFile);
  const playingPath = playingFile?.path;
  useEffect(() => {
    if (!hasPlayingFile || playingPath === undefined) {
      setLoopMode(readInitialPlayerLoopModeFromLs());
      return;
    }
    const session = readInitialPlayerLoopModeFromLs();
    const next = resolveLoopModeForPlay(readLoopModeForPath(playingPath), session);
    if (next === "off" || next === "all") writePlayerLoopModeToLs(next);
    setLoopMode(next);
  }, [hasPlayingFile, playingPath]);

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.loop = loopMode === "one";
  }, [loopMode, playingFile?.path]);

  const syncProgressFromVideo = useCallback((v: HTMLMediaElement) => {
    if (!isFinite(v.duration) || v.duration <= 0) return;
    const t = v.currentTime;
    setCurrentTime(t);
    setDuration(v.duration);
    setProgress((t / v.duration) * 100);
    if (v.buffered.length > 0) {
      setBuffered((v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
    }
  }, []);

  const applySeekRatio = useCallback(
    (ratio: number, opts?: { persist?: boolean }) => {
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      const r = Math.min(1, Math.max(0, ratio));
      const t = r * v.duration;
      isUserSeekingRef.current = true;
      setScrubPreviewRatio(r);
      setCurrentTime(t);
      setProgress(r * 100);
      v.currentTime = t;
      if (opts?.persist && playingFile) {
        writePlaybackPos(playingFile.path, t, v.duration);
        lastPlaybackPersistRef.current = Date.now();
      }
    },
    [playingFile],
  );

  const handleSeeked = useCallback(() => {
    isUserSeekingRef.current = false;
    setScrubPreviewRatio(null);
    const v = mediaRef.current;
    if (v) syncProgressFromVideo(v);
  }, [syncProgressFromVideo]);

  const applyInitialMediaSeek = (v: HTMLMediaElement) => {
    if (isUserSeekingRef.current) return;
    if (!playingFile) return;
    applyMediaOutputState(v, (volumeLabel / 100) * endFadeGainRef.current, isMuted);
    v.preservesPitch = true;
    v.playbackRate = playbackSpeed;

    const handoffTime = playInMiniStartTimeRef.current;
    const isHandoff = handoffTime !== null;
    if (
      !isHandoff &&
      resumeSeekAppliedPathRef.current === playingFile.path &&
      isFinite(v.duration) &&
      v.duration > 0
    ) {
      return;
    }

    if (!isFinite(v.duration) || v.duration <= 0) return;

    let t: number;
    if (isHandoff) {
      t = handoffTime;
      t = Math.min(Math.max(0, t), v.duration);
      playInMiniStartTimeRef.current = null;
      resumeSeekAppliedPathRef.current = playingFile.path;
    } else if (playingAudioOnly) {
      t = 0;
      resumeSeekAppliedPathRef.current = playingFile.path;
    } else {
      t = readResumeSeconds(playingFile.path, v.duration, {
        rewindSeconds: RESUME_REWIND_SEC,
      });
      resumeSeekAppliedPathRef.current = playingFile.path;
    }
    v.currentTime = t;
    if (handoffPausedRef.current) {
      v.pause();
      setIsPaused(true);
      handoffPausedRef.current = false;
    }
  };

  const seekToTimeSeconds = useCallback(
    (t: number) => {
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      applySeekRatio(t / v.duration, { persist: true });
    },
    [applySeekRatio],
  );

  const togglePlay = () => {
    if (blockClickRef.current) {
      blockClickRef.current = false;
      return;
    }
    const media = mediaRef.current;
    if (!media) return;
    if (media.paused) {
      applyMediaOutputState(media, (volumeLabel / 100) * endFadeGainRef.current, isMuted);
      void media.play().catch(() => {});
      setIsPaused(false);
      showCenterFeedback({ kind: "play" });
    } else {
      media.pause();
      setIsPaused(true);
      showCenterFeedback({ kind: "pause" });
      savePlaybackPos();
    }
  };

  const seek = (seconds: number) => {
    const v = mediaRef.current;
    if (!v || !isFinite(v.duration) || v.duration <= 0) return;
    const next = Math.min(v.duration, Math.max(0, v.currentTime + seconds));
    applySeekRatio(next / v.duration, { persist: true });
    showSkip(seconds);
  };

  const cycleLoop = useCallback(() => {
    setLoopMode((prev) => {
      const next = cycleLoopMode(prev);
      if (playingFile) writeLoopModeForPath(playingFile.path, next);
      if (next !== "one") writePlayerLoopModeToLs(next);
      if (mediaRef.current) mediaRef.current.loop = next === "one";
      return next;
    });
  }, [playingFile]);

  return {
    playingFile,
    setPlayingFile,
    coverArtSrc,
    playingAudioOnly,
    isPaused,
    setIsPaused,
    endFadeGainRef,
    progress,
    setProgress,
    duration,
    setDuration,
    currentTime,
    setCurrentTime,
    buffered,
    setBuffered,
    scrubPreviewRatio,
    loopMode,
    setLoopMode,
    volumeLabel,
    setVolumeLabel,
    isMuted,
    setIsMuted,
    mediaRef,
    mediaPathRef,
    playInMiniStartTimeRef,
    handoffPausedRef,
    resumeSeekAppliedPathRef,
    wasPlayingBeforeScrubRef,
    isUserSeekingRef,
    lastPlaybackPersistRef,
    progressRafRef,
    playbackSpeed,
    setPlaybackSpeed,
    blockClickRef,
    videoSurfaceRef,
    applySeekRatio,
    handleSeeked,
    applyInitialMediaSeek,
    seekToTimeSeconds,
    togglePlay,
    seek,
    cycleLoop,
  };
}
