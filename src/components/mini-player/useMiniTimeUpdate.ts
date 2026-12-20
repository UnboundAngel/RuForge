import { useEffect, useRef } from "react";
import { isAudioOnlyPath } from "@/mediaKind";
import { onVideoWatchTick, syncVideoWatchSession } from "@/lib/videoWatchActivity";
import { writePlaybackPos } from "@/playbackStorage";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniTimeUpdate(
  core: MiniPlaybackCore,
  checkGhostChapterPause: (v: HTMLMediaElement, t: number) => void,
) {
  const {
    playingFile,
    playbackSpeed,
    mediaRef,
    isUserSeekingRef,
    progressRafRef,
    lastPlaybackPersistRef,
    setCurrentTime,
    setDuration,
    setProgress,
    setBuffered,
  } = core;

  const playingFileRef = useRef(playingFile);
  playingFileRef.current = playingFile;
  const playingPath = playingFile?.path;

  useEffect(() => {
    const file = playingFileRef.current;
    if (file && !isAudioOnlyPath(file.path)) {
      syncVideoWatchSession(file, "mini", "switched");
    }
  }, [playingPath]);

  const handleTimeUpdate = () => {
    if (isUserSeekingRef.current) return;
    if (progressRafRef.current != null) return;
    progressRafRef.current = requestAnimationFrame(() => {
      progressRafRef.current = null;
      if (isUserSeekingRef.current) return;
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration)) return;
      if (playingFile && !isAudioOnlyPath(playingFile.path)) {
        onVideoWatchTick(playbackSpeed, !v.paused);
      }
      const { currentTime, duration } = v;
      setCurrentTime(currentTime);
      setDuration(duration);
      setProgress((currentTime / duration) * 100);
      checkGhostChapterPause(v, currentTime);
      if (v.buffered.length > 0) {
        setBuffered((v.buffered.end(v.buffered.length - 1) / duration) * 100);
      }
      const now = Date.now();
      if (playingFile && now - lastPlaybackPersistRef.current > 4000 && duration > 0) {
        lastPlaybackPersistRef.current = now;
        if (currentTime > 0.5) {
          writePlaybackPos(playingFile.path, currentTime, duration);
        }
      }
    });
  };

  return { handleTimeUpdate };
}
