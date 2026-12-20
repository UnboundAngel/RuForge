import { useEffect, useMemo, useRef } from "react";
import { mediaSrc } from "@/lib/mediaSrc";
import type { MediaFile } from "../../types";
import { readAudioPrefetchNext } from "../../audioPlaybackPrefs";
import type { PlayerCore } from "./types";

export function useAudioDelegation(
  {
    file,
    audioOnly,
    audioDelegated,
    hostAudio,
    hostTime,
    mediaRef,
    setIsPaused,
    setCurrentTime,
    setDuration,
    setProgress,
  }: PlayerCore,
  folderAudioPlaylist: MediaFile[],
  setPlaybackSpeedState: (speed: number) => void,
) {
  const audioMediaSrc = useMemo(
    () => (audioOnly ? mediaSrc(file.path) : ""),
    [audioOnly, file.path],
  );
  const prefetchAudioRef = useRef<HTMLAudioElement | null>(null);

  /** crossOrigin before src so asset URLs are CORS-clean for Web Audio MediaElementSource. */
  useEffect(() => {
    if (audioDelegated || !audioOnly || !audioMediaSrc) return;
    const el = mediaRef.current;
    if (!el) return;
    el.crossOrigin = "anonymous";
    if (el.src !== audioMediaSrc) {
      el.src = audioMediaSrc;
    }
  }, [audioDelegated, audioOnly, audioMediaSrc, mediaRef]);

  useEffect(() => {
    if (!audioDelegated || !hostAudio) return;
    setIsPaused(hostAudio.paused);
    setCurrentTime(hostTime);
    setDuration(hostAudio.duration);
    if (hostAudio.duration > 0) {
      setProgress((hostTime / hostAudio.duration) * 100);
    }
    setPlaybackSpeedState(hostAudio.playbackSpeed);
  }, [
    audioDelegated,
    hostAudio,
    hostAudio?.paused,
    hostTime,
    hostAudio?.duration,
    hostAudio?.playbackSpeed,
    setIsPaused,
    setCurrentTime,
    setDuration,
    setProgress,
    setPlaybackSpeedState,
  ]);

  const playlistIdx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
  const nextInFolder =
    playlistIdx >= 0 && playlistIdx < folderAudioPlaylist.length - 1
      ? folderAudioPlaylist[playlistIdx + 1]
      : null;
  const prefetchNextEnabled =
    audioOnly && !audioDelegated && readAudioPrefetchNext() && nextInFolder !== null;

  useEffect(() => {
    if (!prefetchNextEnabled || !nextInFolder) return;
    const el = prefetchAudioRef.current;
    if (!el) return;
    const src = mediaSrc(nextInFolder.path);
    el.crossOrigin = "anonymous";
    if (el.src !== src) {
      el.src = src;
    }
  }, [prefetchNextEnabled, nextInFolder]);

  return { audioMediaSrc, prefetchAudioRef, prefetchNextEnabled, nextInFolder };
}
