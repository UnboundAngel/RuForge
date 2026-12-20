import { useState, useCallback } from "react";
import { emit } from "@tauri-apps/api/event";
import { emitVideoMiniTeardown } from "@/lib/mainPlaybackClaim";
import { closeVideoWatchSession } from "@/lib/videoWatchActivity";
import { readAudioAutoAdvanceFolder, readAudioPrefetchNext } from "@/audioPlaybackPrefs";
import { writePlaybackPos } from "@/playbackStorage";
import type { MediaFile } from "@/types";
import { incrementViewCount } from "./incrementViewCount";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";
import type { useMiniEndScreen } from "./useMiniEndScreen";

export function useMiniTrackNav({
  core,
  end,
  audioPlaylistMini,
  videoPlaylistMini,
  setIsMediaSelectorOpen,
}: {
  core: MiniPlaybackCore;
  end: ReturnType<typeof useMiniEndScreen>;
  audioPlaylistMini: MediaFile[];
  videoPlaylistMini: MediaFile[];
  setIsMediaSelectorOpen: (v: boolean) => void;
}) {
  const { playingFile, setPlayingFile, playingAudioOnly, loopMode, setIsPaused, mediaRef, endFadeGainRef } = core;
  const {
    endScreen,
    setEndScreen,
    setEndDimOpacity,
    setEndCardHovered,
    endSuggestionsForPathRef,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
  } = end;
  const [isShuffling, setIsShuffling] = useState(false);

  const playlistIdxMini =
    playingFile && playingAudioOnly
      ? audioPlaylistMini.findIndex((p) => p.path === playingFile.path)
      : -1;
  const nextMini =
    playingFile && playlistIdxMini >= 0 && playlistIdxMini < audioPlaylistMini.length - 1
      ? audioPlaylistMini[playlistIdxMini + 1]
      : null;
  const prefetchMini = Boolean(playingAudioOnly && readAudioPrefetchNext() && nextMini);

  const playlistVideoIdxMini =
    playingFile && !playingAudioOnly
      ? videoPlaylistMini.findIndex((p) => p.path === playingFile.path)
      : -1;
  const nextVideoMini =
    playingFile &&
    !playingAudioOnly &&
    playlistVideoIdxMini >= 0 &&
    playlistVideoIdxMini < videoPlaylistMini.length - 1
      ? videoPlaylistMini[playlistVideoIdxMini + 1]
      : null;

  const wrapFolderNext = useCallback((): MediaFile | null => {
    const playlist = playingAudioOnly ? audioPlaylistMini : videoPlaylistMini;
    if (!playingFile || playlist.length < 2) return null;
    const idx = playlist.findIndex((p) => p.path === playingFile.path);
    if (idx < 0) return null;
    return playlist[(idx + 1) % playlist.length] ?? null;
  }, [playingFile, playingAudioOnly, audioPlaylistMini, videoPlaylistMini]);

  const handleSelectMedia = (file: MediaFile) => {
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    endFadeGainRef.current = 1;
    endSuggestionsForPathRef.current = null;
    setPlayingFile(file);
    incrementViewCount(file);
    setIsMediaSelectorOpen(false);
    void emit("stop-playback", "mini-player");
  };

  const returnToLibraryBrowse = () => {
    if (mediaRef.current) {
      mediaRef.current.pause();
    }
    setIsPaused(true);
    setIsMediaSelectorOpen(false);
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    endFadeGainRef.current = 1;
    endSuggestionsForPathRef.current = null;
    setPlayingFile(null);
    emitVideoMiniTeardown();
  };

  const pickShuffleNext = (): MediaFile | null => {
    const playlist = playingAudioOnly ? audioPlaylistMini : videoPlaylistMini;
    if (!playingFile || playlist.length < 2) return null;
    const others = playlist.filter((p) => p.path !== playingFile.path);
    const pool = others.length > 0 ? others : playlist;
    return pool[Math.floor(Math.random() * pool.length)] ?? null;
  };

  const queuedNext = playingAudioOnly ? nextMini : nextVideoMini;
  const resolveNextTrack = (): MediaFile | null => {
    if (isShuffling) return pickShuffleNext();
    return queuedNext;
  };

  const handleVideoPlaybackEnded = () => {
    if (!playingFile || playingAudioOnly) return;
    if (loopMode === "one") return;
    closeVideoWatchSession("completed");
    if (loopMode === "all") {
      const next = wrapFolderNext();
      if (next) {
        handleSelectMedia(next);
        return;
      }
    }
    const v = mediaRef.current;
    if (v && isFinite(v.duration) && v.duration > 0) {
      writePlaybackPos(playingFile.path, v.duration, v.duration);
    }
    const suggestions = ensureEndSuggestions();
    endFadeGainRef.current = 0;
    applyVideoOutputWithFade();
    setEndDimOpacity(1);
    setEndCardHovered(false);
    if (suggestions.length === 0) {
      setEndScreen(null);
      if (readAudioAutoAdvanceFolder()) {
        returnToLibraryBrowse();
        return;
      }
      setIsPaused(true);
      return;
    }
    setIsPaused(true);
    setEndScreen({
      phase: "ended",
      suggestions,
      autoplayArmed: readAudioAutoAdvanceFolder(),
    });
  };

  const handleAudioEnded = () => {
    if (loopMode === "one") return;
    if (loopMode === "all") {
      const next = wrapFolderNext();
      if (next) {
        handleSelectMedia(next);
        return;
      }
    }
    const v = mediaRef.current;
    if (playingFile && v && isFinite(v.duration) && v.duration > 0) {
      writePlaybackPos(playingFile.path, v.duration, v.duration);
    }
    const advance = readAudioAutoAdvanceFolder();
    if (advance && playingFile) {
      const next = resolveNextTrack();
      if (next) {
        handleSelectMedia(next);
        return;
      }
    }
    returnToLibraryBrowse();
  };

  const handleEndScreenSelect = (next: MediaFile) => {
    handleSelectMedia(next);
  };

  const handleEndScreenPlayNow = () => {
    const primary = endScreen?.suggestions[0];
    if (!primary) return;
    handleEndScreenSelect(primary);
  };

  const skipToNextTrack = () => {
    if (!playingFile) return;
    const next = resolveNextTrack();
    if (next) handleSelectMedia(next);
  };

  const toggleShuffle = () => {
    const next = !isShuffling;
    setIsShuffling(next);
    if (next) {
      const random = pickShuffleNext();
      if (random) handleSelectMedia(random);
    }
  };

  return {
    isShuffling,
    nextMini,
    prefetchMini,
    queuedNext,
    handleSelectMedia,
    handleVideoPlaybackEnded,
    handleAudioEnded,
    handleEndScreenSelect,
    handleEndScreenPlayNow,
    skipToNextTrack,
    toggleShuffle,
  };
}
