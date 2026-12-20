import { useState, useEffect, useRef, useCallback } from "react";
import { applyMediaOutputState } from "@/applyMediaOutputState";
import { readAudioAutoAdvanceFolder } from "@/audioPlaybackPrefs";
import {
  VIDEO_END_CARDS_DIM,
  VIDEO_END_CARDS_HOVER_DIM,
  endScreenFadeGain,
  endScreenFadeProgress,
  pickVideoEndScreenSuggestions,
  videoEndCardsLeadSec,
  videoEndFadeSec,
} from "@/videoEndScreenSuggestions";
import type { VideoEndScreenPhase } from "@/components/VideoEndScreen";
import type { MediaFile } from "@/types";
import type { MiniPlaybackCore } from "./useMiniPlaybackCore";

export function useMiniEndScreen(core: MiniPlaybackCore, videoPlaylistMini: MediaFile[]) {
  const {
    playingFile,
    playingAudioOnly,
    loopMode,
    duration,
    currentTime,
    volumeLabel,
    isMuted,
    mediaRef,
    endFadeGainRef,
  } = core;

  const [endScreen, setEndScreen] = useState<{
    phase: VideoEndScreenPhase;
    suggestions: MediaFile[];
    autoplayArmed: boolean;
  } | null>(null);
  const [endDimOpacity, setEndDimOpacity] = useState(0);
  const [endCardHovered, setEndCardHovered] = useState(false);
  const [endCardsHidden, setEndCardsHidden] = useState(false);
  const endSuggestionsForPathRef = useRef<{
    path: string;
    suggestions: MediaFile[];
  } | null>(null);

  const applyVideoOutputWithFade = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, (volumeLabel / 100) * endFadeGainRef.current, isMuted);
  }, [volumeLabel, isMuted, mediaRef, endFadeGainRef]);

  const ensureEndSuggestions = useCallback((): MediaFile[] => {
    if (!playingFile) return [];
    const cached = endSuggestionsForPathRef.current;
    if (cached?.path === playingFile.path) return cached.suggestions;
    const suggestions = pickVideoEndScreenSuggestions(
      playingFile.path,
      videoPlaylistMini,
    );
    endSuggestionsForPathRef.current = { path: playingFile.path, suggestions };
    return suggestions;
  }, [playingFile, videoPlaylistMini]);

  const handleEndScreenCancelTimer = () => {
    setEndScreen((prev) => (prev ? { ...prev, autoplayArmed: false } : null));
  };

  const handleEndCardHoverChange = (hovered: boolean) => {
    setEndCardHovered(hovered);
  };

  const handleEndCardsHide = () => {
    setEndCardsHidden(true);
    setEndCardHovered(false);
    setEndScreen((prev) => (prev?.phase === "cards" ? null : prev));
  };

  useEffect(() => {
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    setEndCardsHidden(false);
    endFadeGainRef.current = 1;
    endSuggestionsForPathRef.current = null;
  }, [playingFile?.path, endFadeGainRef]);

  useEffect(() => {
    if (loopMode !== "off") {
      setEndScreen(null);
      setEndDimOpacity(0);
      setEndCardHovered(false);
      endFadeGainRef.current = 1;
    }
  }, [loopMode, endFadeGainRef]);

  useEffect(() => {
    if (!playingFile || playingAudioOnly || loopMode !== "off") {
      if (endFadeGainRef.current !== 1) {
        endFadeGainRef.current = 1;
        applyVideoOutputWithFade();
      }
      if (endDimOpacity !== 0) setEndDimOpacity(0);
      if (endCardHovered) setEndCardHovered(false);
      if (endScreen?.phase === "cards") setEndScreen(null);
      return;
    }
    if (endScreen?.phase === "ended") {
      endFadeGainRef.current = 0;
      applyVideoOutputWithFade();
      if (endDimOpacity !== 1) setEndDimOpacity(1);
      return;
    }
    if (!isFinite(duration) || duration <= 0) return;

    const remaining = duration - currentTime;
    const leadSec = videoEndCardsLeadSec(duration);
    const fadeSec = videoEndFadeSec(duration);
    const fadeProgress = endScreenFadeProgress(remaining, fadeSec);
    const nextGain = endScreenFadeGain(remaining, fadeSec);
    if (endFadeGainRef.current !== nextGain) {
      endFadeGainRef.current = nextGain;
      applyVideoOutputWithFade();
    }

    if (remaining <= leadSec) {
      const suggestions = endCardsHidden ? [] : ensureEndSuggestions();
      if (suggestions.length === 0) {
        if (endScreen) setEndScreen(null);
        const dim = fadeProgress;
        if (endDimOpacity !== dim) setEndDimOpacity(dim);
        return;
      }
      if (!endScreen || endScreen.phase !== "cards") {
        setEndScreen({
          phase: "cards",
          suggestions,
          autoplayArmed: readAudioAutoAdvanceFolder(),
        });
      }
      const hoverDim = endCardHovered ? VIDEO_END_CARDS_HOVER_DIM : VIDEO_END_CARDS_DIM;
      const dim = Math.max(hoverDim, fadeProgress);
      if (endDimOpacity !== dim) setEndDimOpacity(dim);
      return;
    }

    if (endScreen?.phase === "cards") setEndScreen(null);
    if (endCardHovered) setEndCardHovered(false);
    if (endDimOpacity !== 0) setEndDimOpacity(0);
    if (endFadeGainRef.current !== 1) {
      endFadeGainRef.current = 1;
      applyVideoOutputWithFade();
    }
  }, [
    playingFile,
    playingAudioOnly,
    loopMode,
    duration,
    currentTime,
    endScreen,
    endCardHovered,
    endCardsHidden,
    endDimOpacity,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    endFadeGainRef,
  ]);

  return {
    endScreen,
    setEndScreen,
    endDimOpacity,
    setEndDimOpacity,
    setEndCardHovered,
    endSuggestionsForPathRef,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    handleEndScreenCancelTimer,
    handleEndCardHoverChange,
    handleEndCardsHide,
  };
}
