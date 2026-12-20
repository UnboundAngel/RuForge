import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { LoopMode } from "@/playbackLoopStorage";
import type { MediaFile } from "../../types";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { applyMediaOutputState } from "../../applyMediaOutputState";
import { readAudioAutoAdvanceFolder } from "../../audioPlaybackPrefs";
import {
  VIDEO_END_CARDS_DIM,
  VIDEO_END_CARDS_HOVER_DIM,
  endScreenFadeGain,
  endScreenFadeProgress,
  videoEndCardsLeadSec,
  videoEndFadeSec,
} from "../../videoEndScreenSuggestions";
import { playlistLoopNext } from "../../lib/playlistPlayback";
import { useVideoEndPlan } from "../../hooks/useVideoEndPlan";
import type { VideoEndScreenCreator, VideoEndScreenPhase } from "../VideoEndScreen";
import { openCreatorPage } from "../library/creatorPageStore";
import type { PlayerCore } from "./types";

export function usePlayerEndScreen(
  { file, audioOnly, audioDelegated, mediaRef, duration, currentTime }: PlayerCore,
  opts: {
    folderAudioPlaylist: MediaFile[];
    inVideoPlaylist: boolean;
    videoLibrarySorted: MediaFile[];
    loopMode: LoopMode;
    volume: number;
    isMuted: boolean;
    setCommentsPanelOpen: (open: boolean) => void;
    onBack: () => void;
  },
) {
  const { folderAudioPlaylist, inVideoPlaylist, videoLibrarySorted, loopMode, volume, isMuted, setCommentsPanelOpen, onBack } = opts;
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);
  const setMusicQueueSource = useRuforgeStore((s) => s.setMusicQueueSource);
  const [endScreen, setEndScreen] = useState<{
    phase: VideoEndScreenPhase;
    suggestions: MediaFile[];
    autoplayArmed: boolean;
  } | null>(null);
  const [endDimOpacity, setEndDimOpacity] = useState(0);
  const [endCardHovered, setEndCardHovered] = useState(false);
  const [endCardsHidden, setEndCardsHidden] = useState(false);
  const endFadeGainRef = useRef(1);
  const { hasPlan, ensureEndSuggestions, resetEndSuggestions, playlistAutoplay, atPlaylistEnd } =
    useVideoEndPlan(file, folderAudioPlaylist, inVideoPlaylist, videoLibrarySorted);

  useEffect(() => {
    setCommentsPanelOpen(false);
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    setEndCardsHidden(false);
    endFadeGainRef.current = 1;
    resetEndSuggestions();
  }, [file.path, resetEndSuggestions, setCommentsPanelOpen]);

  useEffect(() => {
    if (loopMode !== "off") {
      setEndScreen(null);
      setEndDimOpacity(0);
      setEndCardHovered(false);
      endFadeGainRef.current = 1;
    }
  }, [loopMode]);

  const applyVideoOutputWithFade = useCallback(() => {
    if (audioDelegated) return;
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, volume * endFadeGainRef.current, isMuted);
  }, [audioDelegated, volume, isMuted, mediaRef]);

  const applyVolumeToMedia = useCallback(
    (vol: number, muted: boolean) => {
      if (audioDelegated) return;
      const el = mediaRef.current;
      if (!el) return;
      applyMediaOutputState(el, vol * endFadeGainRef.current, muted);
    },
    [audioDelegated, mediaRef],
  );

  const handleEndScreenSelect = useCallback(
    (next: MediaFile) => {
      setEndScreen(null);
      setEndDimOpacity(0);
      setEndCardHovered(false);
      endFadeGainRef.current = 1;
      if (!hasPlan) setMusicQueueSource(null);
      setPlayingFile(next);
    },
    [hasPlan, setMusicQueueSource, setPlayingFile],
  );

  const handleEndScreenLoopPlaylist = useCallback(() => {
    const first = playlistLoopNext(file, folderAudioPlaylist);
    if (first) handleEndScreenSelect(first);
  }, [file, folderAudioPlaylist, handleEndScreenSelect]);

  const handleEndScreenCancelTimer = useCallback(() => {
    setEndScreen((prev) => (prev ? { ...prev, autoplayArmed: false } : null));
  }, []);

  const handleEndScreenPlayNow = useCallback(() => {
    const primary = endScreen?.suggestions[0];
    if (!primary) return;
    handleEndScreenSelect(primary);
  }, [endScreen, handleEndScreenSelect]);

  const handleEndCardHoverChange = useCallback((hovered: boolean) => {
    setEndCardHovered(hovered);
  }, []);

  const handleEndCardsHide = useCallback(() => {
    setEndCardsHidden(true);
    setEndCardHovered(false);
    setEndScreen((prev) => (prev?.phase === "cards" ? null : prev));
  }, []);

  const endScreenCreator = useMemo((): VideoEndScreenCreator | null => {
    const channelId = file.youtube?.channelId;
    const channel = file.youtube?.channel?.trim();
    return channelId && channel ? { channelId, channel } : null;
  }, [file.youtube?.channelId, file.youtube?.channel]);

  const handleEndScreenOpenCreator = useCallback(
    (creator: VideoEndScreenCreator) => {
      onBack();
      openCreatorPage(creator.channelId, creator.channel);
    },
    [onBack],
  );

  useEffect(() => {
    if (audioOnly || loopMode !== "off") {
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
          autoplayArmed: playlistAutoplay ?? readAudioAutoAdvanceFolder(),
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
    audioOnly,
    loopMode,
    duration,
    currentTime,
    endScreen,
    endCardHovered,
    endCardsHidden,
    endDimOpacity,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    playlistAutoplay,
  ]);

  return {
    endScreen,
    setEndScreen,
    endDimOpacity,
    setEndDimOpacity,
    setEndCardHovered,
    endFadeGainRef,
    applyVideoOutputWithFade,
    applyVolumeToMedia,
    ensureEndSuggestions,
    playlistAutoplay,
    atPlaylistEnd,
    endScreenCreator,
    handleEndScreenSelect,
    handleEndScreenLoopPlaylist,
    handleEndScreenCancelTimer,
    handleEndScreenPlayNow,
    handleEndCardHoverChange,
    handleEndCardsHide,
    handleEndScreenOpenCreator,
  };
}
