import { useState, useRef, useEffect, useLayoutEffect, useCallback, forwardRef, useImperativeHandle, useMemo, isValidElement, cloneElement } from "react";
import { motion, AnimatePresence, useMotionValue, useTransform } from "motion/react";
import { Icon } from "@iconify/react";
import { convertFileSrc, invoke } from "@tauri-apps/api/core";
// @ts-ignore
import { openPath } from "@tauri-apps/plugin-opener";
import {
  Volume2,
  Volume1,
  VolumeX,
  Maximize2,
  Minimize2,
  ArrowLeft,
  SkipBack,
  SkipForward,
  Layers,
  Ellipsis,
  MessageSquare,
  ChevronRight,
  Brackets,
} from "lucide-react";
import { DescriptionText } from "./player/DescriptionText";
import { useVideoDescription } from "@/hooks/useVideoDescription";
import { chaptersFromDescription } from "@/lib/videoDescription";
import type { PlayerSidePanelTab } from "./player/comments/CommentsPanel";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { type Chapter, type FfprobeHint, type MediaFile } from "../types";
import { ScrubHoverPreview } from "./player/ScrubHoverPreview";
import {
  PlayerCenterFeedback,
  usePlayerCenterFeedback,
} from "./player/PlayerCenterFeedback";
import { useScrubberThumbs } from "../useScrubberThumbs";
import { useScrubberHover } from "../hooks/useScrubberHover";
import { readResumeSeconds, RESUME_REWIND_SEC, writePlaybackPos } from "../playbackStorage";
import { readPlaybackSpeed, writePlaybackSpeed } from "../playbackSpeedStorage";
import { LoopModeSwapIcon } from "./ui/LoopModeSwapIcon";
import { useVideoAmbientBackdrop } from "../useVideoAmbientBackdrop";
import {
  readAudioAutoAdvanceFolder,
  readAudioPrefetchNext,
} from "../audioPlaybackPrefs";
import {
  VIDEO_END_CARDS_DIM,
  VIDEO_END_CARDS_HOVER_DIM,
  endScreenFadeGain,
  endScreenFadeProgress,
  videoEndCardsLeadSec,
  videoEndFadeSec,
} from "../videoEndScreenSuggestions";
import { VideoEndScreen, type VideoEndScreenCreator, type VideoEndScreenPhase } from "./VideoEndScreen";
import { openCreatorPage } from "./library/creatorPageStore";
import { isAudioOnlyPath } from "../mediaKind";
import { isInVideoPlaylist, playlistLoopNext } from "../lib/playlistPlayback";
import { nextQueuedVideo } from "../lib/videoQueue";
import { playlistVideoEnded } from "../lib/playlistSession";
import { useVideoSequenceHotkeys } from "../hooks/useVideoSequence";
import { useVideoEndPlan } from "../hooks/useVideoEndPlan";
import { useLibrarySortedMedia } from "./player/useLibrarySortedMedia";
import {
  closeVideoWatchSession,
  onVideoWatchTick,
} from "../lib/videoWatchActivity";
import { fetchSubtitleTracks, revokeSubtitleBlobSrcs, subtitleTracksWithBlobSrc, syncVideoTextTrackModes, type SubtitleTrack } from "../localVideoSubtitles";
import { cookieContextFromSettings } from "@/downloadQueue";
import { useRuforgeStore } from "../store/ruforgeStore";
import { useSubtitleCueOverlay } from "../useSubtitleCueOverlay";
import { applyMediaOutputState } from "../applyMediaOutputState";
import {
  chapterAtTime,
  nextChapterIndex,
  normalizeChapters,
  prevChapterIndex,
  scrubberPercentForTime,
  timeForScrubberClientX,
  timeForScrubberPercent,
} from "../chapters";
import { ChapterScrubber } from "./player/ChapterScrubber";
import { ScrubLoopRange, type SectionLoop } from "./player/ScrubLoopRange";
import { ScrubHeatmap, mostReplayedRange, type HeatmapPoint } from "./player/ScrubHeatmap";
import { AudioHeroStage } from "./player/AudioHeroStage";
import { SponsorBlockScrubOverlay } from "./player/SponsorBlockScrubOverlay";
import { SponsorBlockSkipButton } from "./player/SponsorBlockSkipButton";
import { useSponsorBlockPlayback } from "../hooks/useSponsorBlockPlayback";
import { MainPlaybackProvider } from "../context/MainPlaybackContext";
import {
  getMainPlaybackBridge,
  getMainPlaybackBridgeOwner,
  patchMainPlaybackBridgeTelemetry,
  publishMainPlaybackBridge,
} from "@/lib/mainPlaybackBridge";
import { shouldPlayerOwnBridge } from "../playback/bridgeArbitration";
import { registerPlaybackMediaElement } from "@/lib/playbackMediaElement";
import { peekAnalyserGraph } from "@/audioAnalyserGraph";
import { useOptionalMainAudioCurrentTime, useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { TRANSCRIPT_BY_CHAPTER_LABEL, copyTranscriptForFile, hasTranscriptChapters, type TranscriptVariant } from "../copyTranscript";
import type { SponsorBlockSkipCategory } from "../sponsorBlock";
import {
  COMMENTS_PANEL_WIDTH,
  SlidingCommentsDrawer,
} from "./player/comments/SlidingCommentsDrawer";
import { useVideoComments } from "./player/comments/useVideoComments";
import { NextUpPanel } from "./player/nextUp/NextUpPanel";
import { sortNextUpItems } from "./player/nextUp/nextUpOrder";
import { useExclusiveSidePanels } from "./player/sidePanel/useExclusiveSidePanels";
import { useNextUpSort } from "./player/nextUp/useNextUpSort";
import { PlayerSkipFlash, useSkipFlash } from "./player/PlayerSkipFlash";
import { usePlayerKeyboardShortcuts } from "../hooks/usePlayerKeyboardShortcuts";
import { useFreezeFrameZoom } from "../hooks/useFreezeFrameZoom";
import { FreezeZoomPill } from "./player/FreezeZoomPill";
import {
  PlayerBarGroupBubble,
  PlayerBarInnerButton,
  PlayerBarTextBubble,
  playerBarSoloBtnClass,
} from "./player/PlayerBarCluster";
import { PlayerBarVolumeBubble } from "./player/PlayerBarVolumeBubble";

const SCRUB_DUCK_OUT_SEC = 0.008;
const SCRUB_DUCK_IN_SEC = 0.012;

const SpeedIcon = ({ speed, className = "" }: { speed: number; className?: string }) => {
  const speedToAngle: Record<number, number> = {
    0.25: -90, 0.5: -60, 0.75: -30, 1: 0, 1.25: 30, 1.5: 60, 1.75: 90, 2: 120
  };
  const angle = speedToAngle[speed] || 0;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" className={className}>
      <path fill="currentColor" d="m20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1a10 10 0 0 0-.27-10.44z"/>
      <path 
        fill="currentColor" 
        d="M10.59 15.41a2 2 0 0 0 2.83 0l5.66-8.49l-8.49 5.66a2 2 0 0 0 0 2.83"
        style={{ 
          transform: `rotate(${-45 + angle}deg)`,
          transformOrigin: '12px 14px',
          transition: 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1)'
        }}
      />
    </svg>
  );
};

const Tooltip = ({ text, children, className = "" }: { text: string; children: React.ReactNode; className?: string }) => (
  <div className={`relative inline-flex items-center justify-center ${className}`} data-tooltip={text}>
    {isValidElement<{ "aria-label"?: string }>(children) ? cloneElement(children, { "aria-label": text }) : children}
  </div>
);

interface PlayerViewProps {
  onSubtitleToggle?: (enabled: boolean) => void;
  onBack: () => void;
}

const PLAYBACK_SPEEDS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

/** Session memory for the side panel tab; the edge-hold gesture opens it without picking one. */
let lastSidePanelTab: PlayerSidePanelTab = "comments";

export type PlayerViewHandle = {
  getCurrentTime: () => number;
  getIsPaused: () => boolean;
};

const PlayerViewWithFile = forwardRef<PlayerViewHandle, PlayerViewProps & { file: MediaFile }>(function PlayerViewWithFile(
  { file, onSubtitleToggle, onBack },
  ref,
) {
  const { audioLibrarySorted, videoLibrarySorted } = useLibrarySortedMedia();

  const rawFolderPlaylist = useRuforgeStore((s) => s.folderAudioPlaylist);
  const [nextUpSort] = useNextUpSort();
  const inVideoPlaylist = isInVideoPlaylist(file, rawFolderPlaylist);
  // Playlist order is the user's; the global Next-up sort only reorders folder/audio queues.
  const folderAudioPlaylist = useMemo(() => (inVideoPlaylist ? rawFolderPlaylist : sortNextUpItems(rawFolderPlaylist, nextUpSort)), [inVideoPlaylist, rawFolderPlaylist, nextUpSort]);
  const volume = useRuforgeStore((s) => s.volume);
  const isMuted = useRuforgeStore((s) => s.isMuted);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const setVolume = useRuforgeStore((s) => s.setVolume);
  const setMuted = useRuforgeStore((s) => s.setMuted);
  const cycleLoopMode = useRuforgeStore((s) => s.cycleLoopMode);
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);
  const setMusicQueueSource = useRuforgeStore((s) => s.setMusicQueueSource);
  const handlePopOutFromStore = useRuforgeStore((s) => s.handlePopOut);
  const playerResumeAt = useRuforgeStore((s) => s.playerResumeAt);
  const clearPlayerResumeAt = useRuforgeStore((s) => s.clearPlayerResumeAt);

  const subtitlePreferredLang = useRuforgeStore((s) =>
    typeof s.settings.subtitlePreferredLang === "string" ? s.settings.subtitlePreferredLang : null,
  );
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const bumpSponsorBlockStat = useRuforgeStore((s) => s.bumpSponsorBlockStat);
  const settings = useRuforgeStore((s) => s.settings);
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
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomViewportRef = useRef<HTMLDivElement>(null);

  const scrubberRef = useRef<HTMLDivElement>(null);
  const controlsTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  const [showControls, setShowControls] = useState(true);
  const { hoverPercent: scrubberHoverPos, isHovering: isHoveringScrubber, onMouseMove: onScrubberMouseMove, onMouseLeave: onScrubberMouseLeave } = useScrubberHover(scrubberRef);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubDragPercent, setScrubDragPercent] = useState<number | null>(null);
  const [isPressing, setIsPressing] = useState<"left" | "right" | null>(null);
  const [previousSpeed, setPreviousSpeed] = useState(1);
  const pressTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      // The press timer drives the shared host audio's speed, so it must not fire after the player closes.
      if (pressTimeout.current) clearTimeout(pressTimeout.current);
      if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    },
    [],
  );
  const blockClickRef = useRef(false);
  const scrubGenerationRef = useRef(0);
  /** Blocks `timeupdate` from snapping the scrub thumb while a seek is in flight. */
  const isUserSeekingRef = useRef(false);
  const lastPlaybackPersistRef = useRef(0);
  const progressRafRef = useRef<number | null>(null);
  /** Avoid re-seeking on repeat `loadedmetadata` while the same file keeps playing. */
  const resumeSeekAppliedPathRef = useRef<string | null>(null);

  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const subtitleBlobTracksRef = useRef<SubtitleTrack[]>([]);
  const subtitleRawTracksRef = useRef<SubtitleTrack[]>([]);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState("");
  const [isSubtitlesEnabled, setIsSubtitlesEnabled] = useState(false);
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const [showTranscriptMenu, setShowTranscriptMenu] = useState(false);

  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
  const subtitleOverlayTextRef = useRef<HTMLDivElement>(null);
  const subtitleDragRowRef = useRef<HTMLDivElement>(null);
  const [mediaBlendOpacity, setMediaBlendOpacity] = useState(1);
  const prevVideoPathRef = useRef<string | null>(null);

  useEffect(() => {
    if (audioOnly) {
      prevVideoPathRef.current = file.path;
      setMediaBlendOpacity(1);
      return;
    }
    const p = file.path;
    if (prevVideoPathRef.current === null) {
      prevVideoPathRef.current = p;
      setMediaBlendOpacity(1);
      return;
    }
    if (prevVideoPathRef.current === p) {
      setMediaBlendOpacity(1);
      return;
    }
    prevVideoPathRef.current = p;
    setMediaBlendOpacity(0);
    const id = window.setTimeout(() => setMediaBlendOpacity(1), 70);
    return () => clearTimeout(id);
  }, [file.path, audioOnly]);

  useVideoAmbientBackdrop(
    mediaRef as React.RefObject<HTMLVideoElement | null>,
    ambientCanvasRef,
    !audioOnly,
  );

  const [sectionLoop, setSectionLoop] = useState<SectionLoop | null>(null);
  const sectionLoopRef = useRef(sectionLoop);
  sectionLoopRef.current = sectionLoop;
  useEffect(() => {
    setSectionLoop(null);
  }, [file.path]);

  const [heatmap, setHeatmap] = useState<HeatmapPoint[]>([]);
  const mostReplayed = useMemo(() => mostReplayedRange(heatmap), [heatmap]);
  const [fetchedChapters, setFetchedChapters] = useState<Chapter[] | null>(null);
  useEffect(() => {
    setHeatmap([]);
    setFetchedChapters(null);
    if (audioOnly) return;
    let cancelled = false;
    const { settings: s } = useRuforgeStore.getState();
    void invoke<{ heatmap: HeatmapPoint[]; chapters: Chapter[] }>("local_media_youtube_extras", {
      path: file.path,
      browserCookies: s.browserContext || null,
      cookieFile: s.cookieFile || null,
    })
      .then((extras) => {
        if (cancelled) return;
        setHeatmap(extras.heatmap);
        if (extras.chapters.length >= 2) setFetchedChapters(extras.chapters);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [file.path, audioOnly]);

  /** Warm ffprobe disk cache; results are not shown in the player UI. */
  useEffect(() => {
    void invoke<FfprobeHint>("probe_local_media_ffprobe", {
      mediaPath: file.path,
      forceRefresh: false,
    }).catch(() => {});
  }, [file.path]);

  const subtitlePreferredLangRef = useRef(subtitlePreferredLang);
  subtitlePreferredLangRef.current = subtitlePreferredLang;

  useEffect(() => {
    setShowSubtitleMenu(false);
    if (audioOnly) {
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
      subtitleRawTracksRef.current = [];
      setSubtitleTracks([]);
      setIsSubtitlesEnabled(false);
      setSelectedSubtitleLang("");
      return;
    }
    revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
    subtitleBlobTracksRef.current = [];
    subtitleRawTracksRef.current = [];
    let cancelled = false;
    fetchSubtitleTracks(file.path)
      .then((raw) => { subtitleRawTracksRef.current = raw; return subtitleTracksWithBlobSrc(raw); })
      .then((tracks) => {
        if (cancelled) {
          revokeSubtitleBlobSrcs(tracks);
          return;
        }
        subtitleBlobTracksRef.current = tracks;
        setSubtitleTracks(tracks);
        const pref = subtitlePreferredLangRef.current?.trim() || null;
        const found = pref
          ? (tracks.find((t) => t.lang === pref) ?? tracks.find((t) => t.lang === `${pref}-orig`))
          : undefined;
        if (pref && found) {
          setSelectedSubtitleLang(found.lang);
          setIsSubtitlesEnabled(true);
        } else {
          setIsSubtitlesEnabled(false);
          setSelectedSubtitleLang(tracks[0]?.lang ?? "");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubtitleTracks([]);
          setIsSubtitlesEnabled(false);
          setSelectedSubtitleLang("");
        }
      });
    return () => {
      cancelled = true;
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
    };
  }, [file.path, audioOnly]);

  useEffect(() => {
    if (audioOnly) return;
    const v = mediaRef.current as HTMLVideoElement | null;
    if (!v) return;
    const apply = () => syncVideoTextTrackModes(v, isSubtitlesEnabled, selectedSubtitleLang);
    apply();
    const id = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(id);
  }, [audioOnly, file.path, isSubtitlesEnabled, selectedSubtitleLang, subtitleTracks]);

  useSubtitleCueOverlay({
    videoRef: mediaRef as React.RefObject<HTMLVideoElement | null>,
    textElRef: subtitleOverlayTextRef,
    dragRowRef: subtitleDragRowRef,
    layoutLimitRef: scrubberRef,
    layoutContainerRef: containerRef,
    inactive: audioOnly,
    captionsEnabled: isSubtitlesEnabled,
    selectedLang: selectedSubtitleLang,
    filePath: file.path,
    subtitleTracks,
  });

  useEffect(() => {
    lastPlaybackPersistRef.current = 0;
    resumeSeekAppliedPathRef.current = null;
  }, [file.path]);

  useEffect(() => {
    return () => {
      if (progressRafRef.current != null) {
        cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    };
  }, []);

  const [isVolumeDragging, setIsVolumeDragging] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [playbackSpeed, setPlaybackSpeedState] = useState(() => readPlaybackSpeed());
  const setPlaybackSpeed = (speed: number) => {
    if (audioDelegated && hostAudio) {
      hostAudio.setPlaybackSpeed(speed);
    }
    writePlaybackSpeed(speed);
    setPlaybackSpeedState(speed);
  };
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const { showPlaylist, setShowPlaylist, commentsPanelOpen, setCommentsPanelOpen } = useExclusiveSidePanels();
  const [endScreen, setEndScreen] = useState<{
    phase: VideoEndScreenPhase;
    suggestions: MediaFile[];
    autoplayArmed: boolean;
  } | null>(null);
  const [endDimOpacity, setEndDimOpacity] = useState(0);
  const [endCardHovered, setEndCardHovered] = useState(false);
  const [endCardsHidden, setEndCardsHidden] = useState(false);
  const endFadeGainRef = useRef(1);
  const [sidePanelTab, setSidePanelTabState] = useState<PlayerSidePanelTab>(() => lastSidePanelTab);
  const setSidePanelTab = useCallback((tab: PlayerSidePanelTab) => {
    lastSidePanelTab = tab;
    setSidePanelTabState(tab);
  }, []);
  const { text: descriptionText, loading: descriptionLoading, viewCount: descriptionViews, uploadDate: descriptionDate } = useVideoDescription(file.path);
  const [showPlayerMoreMenu, setShowPlayerMoreMenu] = useState(false);
  const { feedback: centerFeedback, showFeedback: showCenterFeedback } =
    usePlayerCenterFeedback();
  const { flash: skipFlash, showSkip } = useSkipFlash();
  const [audioEl, setAudioEl] = useState<HTMLAudioElement | null>(null);
  const commentCookies = useMemo(
    () => cookieContextFromSettings(settings),
    [settings.browserContext, settings.cookieFile],
  );
  const { comments: videoComments, loading: commentsLoading, loadingLabel: commentsLoadingLabel, viewState: commentsViewState, retry: retryComments } = useVideoComments(
    !audioOnly ? file.path : null,
    !audioOnly ? file.sourceUrl : null,
    settings.downloadComments === true,
    commentCookies.browserCookies,
    commentCookies.cookieFile,
  );
  const commentsPanelX = useMotionValue(COMMENTS_PANEL_WIDTH);
  const nextUpPanelX = useMotionValue(COMMENTS_PANEL_WIDTH);
  const handleNextUpPanelX = useCallback((x: number) => nextUpPanelX.set(x), [nextUpPanelX]);
  /** How much of the right edge a side panel covers; the video and the control bar give that space up. */
  const sidePanelInset = useTransform(() =>
    Math.max(COMMENTS_PANEL_WIDTH - commentsPanelX.get(), COMMENTS_PANEL_WIDTH - nextUpPanelX.get(), 0),
  );
  const commentsVideoScale = useTransform(
    sidePanelInset,
    [0, COMMENTS_PANEL_WIDTH],
    [1, 0.82],
  );
  const commentsVideoTranslateX = useTransform(sidePanelInset, (inset) => -inset / 2);

  useEffect(() => {
    setCommentsPanelOpen(false);
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    setEndCardsHidden(false);
    endFadeGainRef.current = 1;
    resetEndSuggestions();
  }, [file.path]);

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
  }, [audioDelegated, volume, isMuted]);

  const applyVolumeToMedia = useCallback(
    (vol: number, muted: boolean) => {
      if (audioDelegated) return;
      const el = mediaRef.current;
      if (!el) return;
      applyMediaOutputState(el, vol * endFadeGainRef.current, muted);
    },
    [audioDelegated],
  );

  const { hasPlan, ensureEndSuggestions, resetEndSuggestions, playlistAutoplay, atPlaylistEnd } =
    useVideoEndPlan(file, folderAudioPlaylist, inVideoPlaylist, videoLibrarySorted);

  const handleCommentsPanelX = useCallback((x: number) => {
    commentsPanelX.set(x);
  }, [commentsPanelX]);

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

  /** Opens the drawer on the last-used tab; the tabs inside it switch between description and comments. */
  const toggleCommentsPanel = useCallback(() => {
    setCommentsPanelOpen(!commentsPanelOpen);
  }, [commentsPanelOpen, setCommentsPanelOpen]);
  const commentsActive = commentsPanelOpen;

  const audioMediaSrc = useMemo(
    () => (audioOnly ? convertFileSrc(file.path) : ""),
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
  }, [audioDelegated, audioOnly, audioMediaSrc]);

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
  ]);

  // Sync volume/mute/loop from store to <video> (store actions persist flat LS for MiniPlayer)
  useEffect(() => {
    if (audioDelegated) return;
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, volume * endFadeGainRef.current, isMuted);
    el.loop = loopMode === "one";
  }, [file.path, volume, isMuted, loopMode]);

  // Sync playback speed (preservesPitch reduces time-stretch artifacts when rate ≠ 1)
  useEffect(() => {
    if (audioDelegated) return;
    if (mediaRef.current) {
      mediaRef.current.preservesPitch = true;
      mediaRef.current.playbackRate = playbackSpeed;
    }
  }, [playbackSpeed]);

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
  }, [file.path, volume, isMuted, audioDelegated, hostAudio, hostTime, showCenterFeedback]);

  const handleMediaCanPlay = useCallback((el: HTMLMediaElement) => {
    applyMediaOutputState(el, volume * endFadeGainRef.current, isMuted);
  }, [volume, isMuted]);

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
  ]);

  const handlePlaybackEnded = useCallback(() => {
    if (loopMode === "one") return;
    const m = mediaRef.current;
    const loop = sectionLoopRef.current;
    if (m && loop?.end != null) {
      m.currentTime = loop.start;
      void m.play().catch(() => {});
      return;
    }
    if (m && isFinite(m.duration) && m.duration > 0) {
      writePlaybackPos(file.path, m.duration, m.duration);
    }
    if (!audioOnly) {
      closeVideoWatchSession("completed");
      playlistVideoEnded(file);
      if (loopMode === "all") {
        const vi = videoLibrarySorted.findIndex((f) => f.path === file.path);
        const loopNext = nextQueuedVideo(file) ?? (inVideoPlaylist
          ? playlistLoopNext(file, folderAudioPlaylist)
          : vi >= 0 ? videoLibrarySorted[(vi + 1) % videoLibrarySorted.length]! : null);
        if (loopNext) {
          setPlayingFile(loopNext);
          return;
        }
        setIsPaused(true);
        return;
      }
      const suggestions = ensureEndSuggestions();
      endFadeGainRef.current = 0;
      applyVideoOutputWithFade();
      setEndDimOpacity(1);
      setEndCardHovered(false);
      if (suggestions.length === 0) {
        setEndScreen(null);
        setIsPaused(true);
        return;
      }
      setIsPaused(true);
      setShowControls(true);
      setEndScreen({
        phase: "ended",
        suggestions,
        autoplayArmed: playlistAutoplay ?? readAudioAutoAdvanceFolder(),
      });
      return;
    }
    const advanceTo = (nextFile: MediaFile) => {
      setPlayingFile(nextFile);
    };
    if (loopMode === "all") {
      const idx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
      if (idx >= 0 && folderAudioPlaylist.length > 0) {
        advanceTo(folderAudioPlaylist[(idx + 1) % folderAudioPlaylist.length]!);
        return;
      }
    }
    if (!readAudioAutoAdvanceFolder()) {
      setIsPaused(true);
      return;
    }
    const idx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
    const folderNeighbor =
      idx >= 0 && idx < folderAudioPlaylist.length - 1 ? folderAudioPlaylist[idx + 1] : null;
    if (folderNeighbor) {
      advanceTo(folderNeighbor);
      return;
    }
    const li = audioLibrarySorted.findIndex((f) => f.path === file.path);
    const libNext = li >= 0 && li < audioLibrarySorted.length - 1 ? audioLibrarySorted[li + 1] : null;
    if (libNext) {
      advanceTo(libNext);
      return;
    }
    setIsPaused(true);
  }, [
    loopMode,
    file,
    inVideoPlaylist,
    playlistAutoplay,
    audioOnly,
    folderAudioPlaylist,
    audioLibrarySorted,
    videoLibrarySorted,
    ensureEndSuggestions,
    applyVideoOutputWithFade,
    setPlayingFile,
  ]);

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
      containerRef.current.requestFullscreen();
    } else {
      document.exitFullscreen();
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return; // Only left click
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    
    const x = e.clientX - rect.left;
    const side = x > rect.width / 2 ? "right" : "left";
    
    pressTimeout.current = setTimeout(() => {
      setIsPressing(side);
      setPreviousSpeed(playbackSpeed);
      const nextSpeed = side === "right" ? 2 : 0.5;
      if (audioDelegated && hostAudio) {
        hostAudio.setPlaybackSpeed(nextSpeed);
      }
      setPlaybackSpeed(nextSpeed);
    }, 500);
  };

  const handleMouseUp = () => {
    if (pressTimeout.current) {
      clearTimeout(pressTimeout.current);
      pressTimeout.current = null;
    }
    if (isPressing) {
      setPlaybackSpeed(previousSpeed);
      setIsPressing(null);
      blockClickRef.current = true;
      // Safety reset in case click event doesn't fire for some reason
      setTimeout(() => { blockClickRef.current = false; }, 50);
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

  const syncProgressFromVideo = useCallback((vid: HTMLMediaElement) => {
    if (!isFinite(vid.duration) || vid.duration <= 0) return;
    setCurrentTime(vid.currentTime);
    setProgress((vid.currentTime / vid.duration) * 100);
    if (vid.buffered.length > 0) {
      setBuffered((vid.buffered.end(vid.buffered.length - 1) / vid.duration) * 100);
    }
  }, []);

  const applyScrubTime = useCallback(
    (t: number, opts?: { persist?: boolean }) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      const ratio = clamped / dur;
      isUserSeekingRef.current = true;
      setScrubDragPercent(ratio * 100);
      setCurrentTime(clamped);
      setProgress(ratio * 100);
      if (audioDelegated && hostAudio) {
        hostAudio.seek(clamped);
      } else if (vid) {
        vid.currentTime = clamped;
      }
      if (opts?.persist) {
        writePlaybackPos(file.path, clamped, dur);
        lastPlaybackPersistRef.current = Date.now();
      }
      syncVideoBridgeTelemetry();
    },
    [file.path, audioDelegated, hostAudio],
  );

  const applyScrubPosition = useCallback(
    (pos: number, opts?: { persist?: boolean }) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      applyScrubTime(pos * dur, opts);
    },
    [applyScrubTime, audioDelegated, hostAudio],
  );

  const chapters = useMemo(() => {
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : file.duration > 0
          ? file.duration
          : 0;
    const real = normalizeChapters(file.chapters?.length ? file.chapters : fetchedChapters, dur);
    return real ?? normalizeChapters(chaptersFromDescription(descriptionText, dur), dur);
  }, [file.chapters, fetchedChapters, file.duration, duration, descriptionText]);

  const [scrubberBarWidthPx, setScrubberBarWidthPx] = useState(0);
  // The scrubber unmounts whenever the controls hide: measure each element it mounts as, and drop hover
  // state on unmount since no mouseleave fires for a removed element.
  const [scrubberEl, setScrubberEl] = useState<HTMLDivElement | null>(null);
  const attachScrubber = useCallback(
    (el: HTMLDivElement | null) => {
      scrubberRef.current = el;
      setScrubberEl(el);
      if (!el) onScrubberMouseLeave();
    },
    [onScrubberMouseLeave],
  );
  useEffect(() => {
    if (!scrubberEl) return;
    const sync = () => setScrubberBarWidthPx(scrubberEl.getBoundingClientRect().width);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(scrubberEl);
    return () => ro.disconnect();
  }, [scrubberEl]);

  const spriteHover = useMemo(() => {
    if (!isHoveringScrubber) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : file.duration > 0
          ? file.duration
          : 0;
    if (!isFinite(dur) || dur <= 0) return null;
    const hoverTimeSec =
      chapters && chapters.length >= 2 && scrubberBarWidthPx > 0
        ? timeForScrubberPercent(chapters, dur, scrubberHoverPos, scrubberBarWidthPx)
        : (scrubberHoverPos / 100) * dur;
    return { hoverTimeSec, isActive: true as const };
  }, [
    isHoveringScrubber,
    scrubberHoverPos,
    duration,
    file.duration,
    chapters,
    scrubberBarWidthPx,
  ]);

  const scrubberThumbs = useScrubberThumbs(file.path, {
    audioOnly,
    allowGenerate: false,
    initialPaths: file.scrubSpritePaths,
    scrubSpritesComplete: file.scrubSpritesComplete,
    spriteHover,
  });

  const activeChapter = useMemo(
    () => (chapters ? chapterAtTime(chapters, currentTime) : null),
    [chapters, currentTime],
  );

  const seekToTimeSeconds = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : 0;
      if (dur <= 0) return;
      applyScrubPosition(Math.min(1, Math.max(0, t / dur)), { persist: true });
    },
    [applyScrubPosition, audioDelegated, hostAudio],
  );

  const onSbAppearance = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "appearances");
    },
    [bumpSponsorBlockStat],
  );

  const onSbManualSkip = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "manualSkips");
    },
    [bumpSponsorBlockStat],
  );

  const onSbDemoteUndo = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSponsorBlockStat(cat, "undoSignals");
    },
    [bumpSponsorBlockStat],
  );

  // Delegated audio plays in the host, so speeding up the local element would desync picture and sound.
  const getSbMediaElement = useCallback(
    () => (audioDelegated ? null : mediaRef.current),
    [audioDelegated],
  );

  const sponsorBlock = useSponsorBlockPlayback({
    file,
    currentTime,
    enabled: settings.sponsorBlockEnabled,
    settings,
    seekTo: seekToTimeSeconds,
    onManualSkip: onSbManualSkip,
    onAppearance: onSbAppearance,
    onDemoteUndo: onSbDemoteUndo,
    getMediaElement: getSbMediaElement,
  });

  const scrubDuration =
    isFinite(duration) && duration > 0
      ? duration
      : file.duration > 0
        ? file.duration
        : 0;

  const jumpPrevChapter = useCallback(() => {
    if (!chapters) return;
    const idx = activeChapter?.index ?? 0;
    const prev = prevChapterIndex(chapters, idx);
    if (prev !== null) seekToTimeSeconds(chapters[prev].start_time);
    else seekToTimeSeconds(0);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const jumpNextChapter = useCallback(() => {
    if (!chapters) return;
    const idx = activeChapter?.index ?? 0;
    const next = nextChapterIndex(chapters, idx);
    if (next !== null) seekToTimeSeconds(chapters[next].start_time);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const toggleSubtitles = useCallback(() => {
    if (subtitleTracks.length === 0) {
      showCenterFeedback({ kind: "cc-unavailable" });
      return;
    }
    if (isSubtitlesEnabled) {
      setIsSubtitlesEnabled(false);
      onSubtitleToggle?.(false);
      showCenterFeedback({ kind: "cc", enabled: false });
      return;
    }
    const track =
      subtitleTracks.find((t) => t.lang === selectedSubtitleLang) ?? subtitleTracks[0];
    if (!track) return;
    setSelectedSubtitleLang(track.lang);
    setIsSubtitlesEnabled(true);
    void updateSetting("subtitlePreferredLang", track.lang);
    onSubtitleToggle?.(true);
    showCenterFeedback({ kind: "cc", enabled: true });
  }, [
    subtitleTracks,
    isSubtitlesEnabled,
    selectedSubtitleLang,
    onSubtitleToggle,
    updateSetting,
    showCenterFeedback,
  ]);

  const sectionLoopActive = sectionLoop?.end != null;
  useEffect(() => {
    if (!sectionLoopActive || isPaused || audioDelegated) return;
    let prev = mediaRef.current?.currentTime ?? 0;
    let raf = 0;
    const tick = () => {
      const vid = mediaRef.current;
      const loop = sectionLoopRef.current;
      if (vid && loop?.end != null) {
        const now = vid.currentTime;
        // Only a playhead crossing the end loops back, so seeking past it on purpose escapes the loop.
        if (prev < loop.end && now >= loop.end) vid.currentTime = loop.start;
        prev = vid.currentTime;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sectionLoopActive, isPaused, audioDelegated]);

  const cycleSectionLoop = useCallback(() => {
    const vid = mediaRef.current;
    if (!vid || scrubDuration <= 0) return;
    const t = vid.currentTime;
    const loop = sectionLoopRef.current;
    if (!loop) {
      setSectionLoop({ start: t, end: null });
      return;
    }
    if (loop.end == null) {
      const start = Math.min(loop.start, t);
      const end = Math.min(scrubDuration, Math.max(loop.start, t, start + 0.5));
      setSectionLoop({ start, end });
      vid.currentTime = start;
      return;
    }
    setSectionLoop(null);
  }, [scrubDuration]);

  const loopPercentForTime = useCallback(
    (t: number) => {
      if (scrubDuration <= 0) return 0;
      return chapters && chapters.length >= 2
        ? scrubberPercentForTime(chapters, scrubDuration, t, scrubberBarWidthPx)
        : (t / scrubDuration) * 100;
    },
    [chapters, scrubDuration, scrubberBarWidthPx],
  );
  const loopMarkerExpandedAt = (t: number) => {
    if (!chapters || chapters.length < 2) return isHoveringScrubber || isScrubbing;
    if (!isHoveringScrubber || scrubDuration <= 0) return false;
    const hoverT = timeForScrubberPercent(chapters, scrubDuration, scrubberHoverPos, scrubberBarWidthPx);
    return chapterAtTime(chapters, hoverT)?.index === chapterAtTime(chapters, t)?.index;
  };
  const loopTimeForClientX = (clientX: number) => {
    const rect = scrubberRef.current?.getBoundingClientRect();
    if (!rect || scrubDuration <= 0) return 0;
    return Math.min(
      scrubDuration,
      Math.max(0, timeForScrubberClientX(chapters, scrubDuration, clientX, rect.left, rect.width)),
    );
  };

  const seekToPercent = useCallback(
    (fraction: number) => {
      if (scrubDuration <= 0) return;
      seekToTimeSeconds(Math.min(scrubDuration, Math.max(0, scrubDuration * fraction)));
    },
    [scrubDuration, seekToTimeSeconds],
  );

  usePlayerKeyboardShortcuts({
    volume,
    playbackSpeed,
    hasChapters: chapters != null && chapters.length > 0,
    togglePlay,
    skip,
    changeVolume,
    toggleMute: () => {
      const next = !useRuforgeStore.getState().isMuted;
      setMuted(next);
      applyVolumeToMedia(volume, next);
      showCenterFeedback({ kind: "volume", level: volume, muted: next });
    },
    setMuted,
    toggleFullscreen,
    cycleLoopMode: () => useRuforgeStore.getState().cycleLoopMode(),
    toggleSubtitles,
    setPlaybackSpeed,
    seekToPercent: scrubDuration > 0 ? seekToPercent : undefined,
    jumpPrevChapter: chapters ? jumpPrevChapter : undefined,
    jumpNextChapter: chapters ? jumpNextChapter : undefined,
  });
  useVideoSequenceHotkeys(file, folderAudioPlaylist, !audioOnly, setPlayingFile);

  const freezeZoom = useFreezeFrameZoom({
    viewportRef: zoomViewportRef,
    mediaRef,
    enabled: !audioOnly && isPaused,
  });

  const handleSeeked = useCallback(() => {
    isUserSeekingRef.current = false;
    setScrubDragPercent(null);
    setIsScrubbing(false);
    const vid = mediaRef.current;
    if (vid) syncProgressFromVideo(vid);
    syncVideoBridgeTelemetry();
  }, [syncProgressFromVideo]);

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

  const beginScrubBridge = useCallback(() => {
    if (audioDelegated && hostAudio) {
      hostAudio.beginScrub();
      return;
    }
    setIsScrubbing(true);
    isUserSeekingRef.current = true;
  }, [audioDelegated, hostAudio]);

  const releaseScrubBridgeVideo = useCallback(
    (seconds: number, dur: number) => {
      const vid = mediaRef.current;
      if (!vid || dur <= 0) return;
      const clamped = Math.max(0, Math.min(dur, seconds));
      const capturedGen = scrubGenerationRef.current;

      const rampGainBackIn = () => {
        if (scrubGenerationRef.current !== capturedGen) return;
        const graph = peekAnalyserGraph(vid);
        if (!graph) return;
        const { gain, ctx } = graph;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(1, ctx.currentTime + SCRUB_DUCK_IN_SEC);
      };

      const performSeek = () => {
        if (scrubGenerationRef.current !== capturedGen) return;
        vid.currentTime = clamped;
        setCurrentTime(clamped);
        setProgress((clamped / dur) * 100);
        syncVideoBridgeTelemetry();

        const onSeeked = () => {
          vid.removeEventListener("seeked", onSeeked);
          if (scrubGenerationRef.current !== capturedGen) return;
          rampGainBackIn();
        };

        if (vid.seeking) {
          vid.addEventListener("seeked", onSeeked);
          return;
        }

        requestAnimationFrame(() => {
          if (scrubGenerationRef.current !== capturedGen) return;
          if (vid.seeking) {
            vid.addEventListener("seeked", onSeeked);
          } else {
            rampGainBackIn();
          }
        });
      };

      const graph = peekAnalyserGraph(vid);
      if (graph) {
        const { gain, ctx } = graph;
        gain.gain.cancelScheduledValues(ctx.currentTime);
        gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0, ctx.currentTime + SCRUB_DUCK_OUT_SEC);
        window.setTimeout(performSeek, SCRUB_DUCK_OUT_SEC * 1000);
      } else {
        performSeek();
      }
    },
    [],
  );

  const releaseScrubBridge = useCallback(
    (seconds: number) => {
      if (audioDelegated && hostAudio) {
        hostAudio.releaseScrub(seconds);
        return;
      }
      const vid = mediaRef.current;
      const dur =
        vid && isFinite(vid.duration) && vid.duration > 0
          ? vid.duration
          : durationRef.current;
      if (dur <= 0) return;
      releaseScrubBridgeVideo(seconds, dur);
    },
    [audioDelegated, hostAudio, releaseScrubBridgeVideo],
  );

  const previewScrubTime = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : duration > 0
              ? duration
              : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      const ratio = clamped / dur;
      isUserSeekingRef.current = true;
      setScrubDragPercent(ratio * 100);
      setCurrentTime(clamped);
      setProgress(ratio * 100);
    },
    [duration, audioDelegated, hostAudio],
  );

  const releaseScrubAtTime = useCallback(
    (t: number) => {
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const dur =
        delegatedDur > 0
          ? delegatedDur
          : vid && isFinite(vid.duration) && vid.duration > 0
            ? vid.duration
            : duration > 0
              ? duration
              : 0;
      if (dur <= 0) return;
      const clamped = Math.min(dur, Math.max(0, t));
      writePlaybackPos(file.path, clamped, dur);
      lastPlaybackPersistRef.current = Date.now();
      releaseScrubBridge(clamped);
      syncVideoBridgeTelemetry();
    },
    [file.path, duration, audioDelegated, hostAudio, releaseScrubBridge],
  );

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

    const dur = vid.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;

    if (resumeSeekAppliedPathRef.current === file.path) return;

    const resume = audioOnly ? 0 : readResumeSeconds(file.path, dur, { rewindSeconds: RESUME_REWIND_SEC });

    resumeSeekAppliedPathRef.current = file.path;
    vid.currentTime = resume;
    setCurrentTime(resume);
    setProgress((resume / dur) * 100);
    syncVideoBridgeTelemetry();
  };

  useEffect(() => {
    if (audioDelegated) return;
    if (playerResumeAt == null || !Number.isFinite(playerResumeAt) || playerResumeAt <= 0) {
      return;
    }

    resumeSeekAppliedPathRef.current = null;

    const applyStoreResume = (): boolean => {
      const vid = mediaRef.current;
      if (!vid) return false;
      const dur = vid.duration;
      if (!Number.isFinite(dur) || dur <= 0) return false;

      const resume = Math.min(Math.max(0, playerResumeAt), dur);
      vid.currentTime = resume;
      setCurrentTime(resume);
      setProgress((resume / dur) * 100);
      resumeSeekAppliedPathRef.current = file.path;
      clearPlayerResumeAt();
      syncVideoBridgeTelemetry();
      return true;
    };

    if (applyStoreResume()) return;

    const vid = mediaRef.current;
    if (!vid) return;

    const onReady = () => {
      applyStoreResume();
    };
    vid.addEventListener("loadedmetadata", onReady);
    vid.addEventListener("durationchange", onReady);
    return () => {
      vid.removeEventListener("loadedmetadata", onReady);
      vid.removeEventListener("durationchange", onReady);
    };
  }, [playerResumeAt, file.path, audioDelegated, clearPlayerResumeAt]);

  // Scrubber drag
  const resolveScrubTime = useCallback(
    (e: { clientX: number }): number => {
      const rect = scrubberRef.current?.getBoundingClientRect();
      const delegatedDur =
        audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
      const vid = mediaRef.current;
      const vidDur = vid && isFinite(vid.duration) ? vid.duration : 0;
      if (!rect || rect.width <= 0) return 0;
      const dur = delegatedDur > 0 ? delegatedDur : duration > 0 ? duration : vidDur;
      if (!isFinite(dur) || dur <= 0) return 0;
      return timeForScrubberClientX(
        chapters,
        dur,
        e.clientX,
        rect.left,
        rect.width,
      );
    },
    [chapters, duration, audioDelegated, hostAudio],
  );

  const handleScrubMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const delegatedDur =
      audioDelegated && hostAudio && hostAudio.duration > 0 ? hostAudio.duration : 0;
    const vid = mediaRef.current;
    const hasDur =
      delegatedDur > 0 || (vid && isFinite(vid.duration) && vid.duration > 0);
    if (!hasDur) return;

    beginScrubBridge();
    previewScrubTime(resolveScrubTime(e));

    const onMove = (ev: MouseEvent) => {
      previewScrubTime(resolveScrubTime(ev));
    };

    const onUp = (ev: MouseEvent) => {
      releaseScrubAtTime(resolveScrubTime(ev));
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  // Controls auto-hide
  const resetControlsTimer = useCallback(() => {
    setShowControls(true);
    if (controlsTimeout.current) clearTimeout(controlsTimeout.current);
    if (!isPaused && !isScrubbing && !isVolumeDragging) {
      controlsTimeout.current = setTimeout(() => setShowControls(false), 3000);
    }
  }, [isPaused, isScrubbing, isVolumeDragging]);

  useEffect(() => {
    resetControlsTimer();
  }, [isPaused, resetControlsTimer]);

  const formatTime = (time: number) => {
    if (!isFinite(time)) return "0:00";
    const h = Math.floor(time / 3600);
    const m = Math.floor((time % 3600) / 60);
    const s = Math.floor(time % 60);
    if (h > 0) return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
    return `${m}:${s.toString().padStart(2, "0")}`;
  };

  const VolumeIconCmp = isMuted || volume === 0 ? VolumeX : volume < 0.5 ? Volume1 : Volume2;
  const volumeIconClass = isMuted ? "w-5 h-5 text-red-500" : "w-5 h-5";
  const playedBarPercent = scrubDragPercent !== null ? scrubDragPercent : progress;
  const coverArtSrc = file.thumbnailPath ?? file.ruforgePosterPath;

  const playlistIdx = folderAudioPlaylist.findIndex((f) => f.path === file.path);
  const prevInFolder =
    playlistIdx > 0 ? folderAudioPlaylist[playlistIdx - 1] : null;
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
    const src = convertFileSrc(nextInFolder.path);
    el.crossOrigin = "anonymous";
    if (el.src !== src) {
      el.src = src;
    }
  }, [prefetchNextEnabled, nextInFolder]);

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

  useEffect(() => {
    togglePlayRef.current = togglePlay;
    seekToTimeRef.current = seekToTimeSeconds;
    beginScrubRef.current = beginScrubBridge;
    releaseScrubRef.current = releaseScrubBridge;
  }, [togglePlay, seekToTimeSeconds, beginScrubBridge, releaseScrubBridge]);

  const mainPlaybackValue = useMemo(
    () => ({
      paused: isPaused,
      currentTime,
      duration,
      togglePlay: () => togglePlayRef.current(),
      seek: (seconds: number) => seekToTimeRef.current(seconds),
      beginScrub: () => beginScrubRef.current(),
      releaseScrub: (seconds: number) => releaseScrubRef.current(seconds),
    }),
    [isPaused, currentTime, duration],
  );

  return (
    <MainPlaybackProvider
      bridgeOwner="player-video"
      active={bridgeActive}
      liveTelemetry
      value={mainPlaybackValue}
    >
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onMouseMove={resetControlsTimer}
      onMouseLeave={() => { if (!isPaused) setShowControls(false); }}
      className={`absolute inset-0 bg-black flex flex-col select-none overflow-hidden z-50 ${!showControls ? 'controls-hidden' : ''}`}
      style={{ cursor: showControls ? "default" : "none" }}
    >
      <NextUpPanel
        open={showPlaylist}
        onOpenChange={setShowPlaylist}
        onAnimatedXChange={handleNextUpPanelX}
        items={folderAudioPlaylist}
        currentPath={file.path}
        wraps={loopMode === "all" && audioOnly}
        onSelect={setPlayingFile}
      />
      {/* Local <video> or host-delegated audio presentation */}
      <div className="absolute inset-0">
        {audioOnly ? (
          <>
            {!audioDelegated && (
              <>
                <audio
                  crossOrigin="anonymous"
                  ref={(node) => {
                    mediaRef.current = node;
                    setAudioEl(node);
                    if (node) {
                      node.crossOrigin = "anonymous";
                      if (audioMediaSrc && node.src !== audioMediaSrc) {
                        node.src = audioMediaSrc;
                      }
                    }
                  }}
                  className="absolute w-px h-px opacity-0 pointer-events-none"
                  preload="metadata"
                  autoPlay
                  onCanPlay={(e) => handleMediaCanPlay(e.currentTarget)}
                  onTimeUpdate={handleTimeUpdate}
                  onSeeked={handleSeeked}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPause={() => setIsPaused(true)}
                  onPlay={() => setIsPaused(false)}
                  onEnded={() => {
                    if (loopMode !== "one") handlePlaybackEnded();
                  }}
                />
                {prefetchNextEnabled && nextInFolder && (
                  <audio
                    crossOrigin="anonymous"
                    ref={prefetchAudioRef}
                    preload="auto"
                    className="absolute w-px h-px opacity-0 pointer-events-none"
                    aria-hidden
                  />
                )}
              </>
            )}
            <div
              className="absolute inset-0"
              onClick={togglePlay}
              onDoubleClick={toggleFullscreen}
              onMouseDown={handleMouseDown}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
              onAuxClick={handleAuxClickMute} data-native-wheel
              onWheel={(e) => {
                if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
                if (e.deltaY === 0) return;
                changeVolume(Math.min(1, Math.max(0, volume + (e.deltaY > 0 ? -0.05 : 0.05))));
              }}
            >
              <AudioHeroStage
                coverSrc={coverArtSrc ? convertFileSrc(coverArtSrc) : null}
                audioEl={audioDelegated && hostAudio ? hostAudio.audioEl : audioEl}
                connectKey={file.path}
                isPaused={isPaused}
                isMuted={isMuted}
              />
            </div>
          </>
        ) : (
          <motion.div
            className="absolute inset-0 flex items-center justify-center transform-gpu"
            style={{ scale: commentsVideoScale, x: commentsVideoTranslateX }}
          >
            <canvas
              ref={ambientCanvasRef}
              className="absolute inset-[-15%] w-[130%] h-[130%] z-0 blur-[100px] opacity-50 pointer-events-none transition-opacity duration-700"
              aria-hidden
            />
            <div
              ref={zoomViewportRef}
              data-zoom={freezeZoom.dataZoom}
              className="freeze-zoom-viewport relative z-10 flex h-full w-full min-h-0 items-center justify-center transition-opacity duration-200"
              style={{ opacity: mediaBlendOpacity }}
            >
              <video
                ref={bindVideoRef}
                src={convertFileSrc(file.path)}
                crossOrigin="anonymous"
                data-zoom={freezeZoom.dataZoom}
                className="freeze-zoom-media relative h-full w-full object-contain"
                style={freezeZoom.mediaStyle}
                autoPlay
                playsInline
                preload="auto"
                poster={coverArtSrc ? convertFileSrc(coverArtSrc) : undefined}
                onCanPlay={(e) => {
                  handleMediaCanPlay(e.currentTarget);
                  registerVideoMediaIfActive(e.currentTarget);
                }}
                onTimeUpdate={handleTimeUpdate}
                onSeeked={handleSeeked}
                onLoadedMetadata={handleLoadedMetadata}
                onPause={() => {
                  syncPausedFromMedia(true);
                  syncVideoBridgeTelemetry();
                }}
                onPlay={() => {
                  syncPausedFromMedia(false);
                  syncVideoBridgeTelemetry();
                  registerVideoMediaIfActive(mediaRef.current);
                }}
                onEnded={() => {
                  if (loopMode !== "one") handlePlaybackEnded();
                }}
                onClick={() => freezeZoom.handleClick(togglePlay)}
                onDoubleClick={() => freezeZoom.handleDoubleClick(toggleFullscreen)}
                onMouseDown={freezeZoom.zoomed ? undefined : handleMouseDown}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
                onAuxClick={handleAuxClickMute} data-native-wheel
                onWheel={(e) => {
                  if (e.ctrlKey) return;
                  if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
                  if (e.deltaY === 0) return;
                  changeVolume(Math.min(1, Math.max(0, volume + (e.deltaY > 0 ? -0.05 : 0.05))));
                }}
              >
                {subtitleTracks.map((t, i) => (
                  <track key={`${file.path}:${t.lang}:${i}`} kind="subtitles" src={t.src} srcLang={t.lang} label={t.label} />
                ))}
              </video>
              <div className="subtitle-overlay-host">
                <div
                  ref={subtitleDragRowRef}
                  data-tooltip="Drag vertically to reposition (stays above the progress bar)"
                  className={`subtitle-overlay-drag-row ${isSubtitlesEnabled ? "" : "pointer-events-none"}`}
                >
                  <div ref={subtitleOverlayTextRef} className="subtitle-overlay-text" aria-live="off" />
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </div>

      {!audioOnly && (
        <SlidingCommentsDrawer
          isOpen={commentsPanelOpen}
          onOpenChange={setCommentsPanelOpen}
          tab={sidePanelTab}
          onTabChange={setSidePanelTab}
          description={(
            <DescriptionText
              text={descriptionText}
              loading={descriptionLoading}
              viewCount={descriptionViews}
              uploadDate={descriptionDate}
              durationSec={isFinite(duration) && duration > 0 ? duration : file.duration}
              onSeek={seekToTimeSeconds}
            />
          )}
          comments={videoComments}
          commentsLoading={commentsLoading}
          commentsLoadingLabel={commentsLoadingLabel}
          commentsViewState={commentsViewState}
          downloadCommentsEnabled={settings.downloadComments === true}
          onCommentsRetry={retryComments}
          onAnimatedXChange={handleCommentsPanelX}
        />
      )}

      {!audioOnly && endDimOpacity > 0 && (
        <div
          className="absolute inset-0 z-[53] pointer-events-none bg-black transition-opacity duration-150"
          style={{ opacity: endDimOpacity }}
          aria-hidden
        />
      )}

      <AnimatePresence>
        {endScreen && (
          <VideoEndScreen
            key={`video-end-screen-${endScreen.phase}`}
            phase={endScreen.phase}
            suggestions={endScreen.suggestions}
            autoplayArmed={endScreen.autoplayArmed}
            creator={endScreenCreator}
            onOpenCreator={handleEndScreenOpenCreator}
            onSelect={handleEndScreenSelect}
            onCancelTimer={handleEndScreenCancelTimer}
            onPlayNow={handleEndScreenPlayNow}
            onLoopPlaylist={atPlaylistEnd ? handleEndScreenLoopPlaylist : undefined}
            onCardHoverChange={handleEndCardHoverChange}
            onHide={handleEndCardsHide}
          />
        )}
      </AnimatePresence>

      {/* Speed Indicator (YouTube style hold) */}
      <AnimatePresence>
        {isPressing && (
          <motion.div
            initial={{ opacity: 0, y: -8, x: "-50%", scale: 0.96 }}
            animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
            exit={{ opacity: 0, y: -8, x: "-50%", scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            className="absolute top-20 left-1/2 z-[100] flex items-center gap-2 rounded-full bg-black/75 py-1.5 pl-3.5 pr-3 shadow-[0_2px_10px_rgba(0,0,0,0.35)] pointer-events-none"
          >
            <span className="text-[13px] font-semibold tabular-nums text-white">
              {isPressing === "right" ? "2×" : "0.5×"}
            </span>
            <span className="flex items-center" aria-hidden>
              {[0, 1, 2].map((i) => (
                <motion.svg
                  key={i}
                  viewBox="0 0 8 10"
                  className="h-2.5 w-2 -ml-px fill-white first:ml-0"
                  initial={{ opacity: 0.25 }}
                  animate={{ opacity: [0.25, 1, 0.25] }}
                  transition={{
                    duration: isPressing === "right" ? 0.9 : 1.8,
                    repeat: Infinity,
                    delay: i * (isPressing === "right" ? 0.15 : 0.3),
                    ease: "easeInOut",
                  }}
                >
                  <path d="M0 0.8v8.4a.6.6 0 0 0 .9.5l6.6-4.2a.6.6 0 0 0 0-1L.9.3A.6.6 0 0 0 0 .8z" />
                </motion.svg>
              ))}
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      {!audioOnly && (
        <motion.div
          style={{ right: sidePanelInset }}
          className="pointer-events-none absolute left-0 top-0 h-24 z-[75]"
        >
          <FreezeZoomPill
            scale={freezeZoom.scale}
            onReset={freezeZoom.reset}
            className="pointer-events-auto right-8 top-[33px]"
          />
        </motion.div>
      )}

      {/* Center feedback (play/pause, volume, captions) */}
      <PlayerCenterFeedback feedback={centerFeedback} />

      <PlayerSkipFlash flash={skipFlash} />

      {/* SponsorBlock skip */}
      <AnimatePresence>
        {sponsorBlock.skipPrompt && (
          <SponsorBlockSkipButton
            key={`${sponsorBlock.skipPrompt.kind}:${sponsorBlock.skipPrompt.category}`}
            prompt={sponsorBlock.skipPrompt}
            onClick={sponsorBlock.handleSkipPromptClick}
          />
        )}
      </AnimatePresence>

      {/* Top Chrome */}
      <AnimatePresence>
        {showControls && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
            style={{ right: sidePanelInset }}
            className="absolute top-0 left-0 px-8 pt-6 pb-20 flex items-start justify-between z-[70] bg-gradient-to-b from-black/85 via-black/30 to-transparent pointer-events-none"
          >
            <div className="flex items-center gap-5 pointer-events-auto">
              <button
                onClick={onBack}
                className="w-11 h-11 flex items-center justify-center text-stone-400 hover:text-white transition-all active:scale-90"
              >
                <ArrowLeft className="w-6 h-6" />
              </button>
              <div>
                <h2 className="text-lg font-black tracking-tight text-white leading-tight truncate max-w-xl">
                  {file.name.replace(/_/g, " ")}
                </h2>
                {(activeChapter || sponsorBlock.sbChapterLabel) && (
                  <p className="text-sm text-stone-400 truncate max-w-xl mt-0.5">
                    {activeChapter
                      ? activeChapter.chapter.title
                      : sponsorBlock.sbChapterLabel}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                  {audioOnly && (
                    <span className="text-[10px] font-black tracking-widest text-sky-400 uppercase px-2 py-0.5 bg-sky-400/10 border border-sky-400/20 rounded-md">
                      AUDIO
                    </span>
                  )}
                  {playbackSpeed !== 1 && (
                    <span className="text-[10px] font-black tracking-widest text-sky-400 uppercase px-2 py-0.5 bg-sky-400/10 border border-sky-400/20 rounded-md">
                      {playbackSpeed}×
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bottom Controls */}
      <AnimatePresence>
        {showControls && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.2 }}
            style={{ right: sidePanelInset }}
            className="absolute bottom-0 left-0 px-3 pb-2 pt-20 z-[70] bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none"
          >
            {/* Scrubber */}
            <div
              ref={attachScrubber}
              className={`relative z-10 w-full min-w-0 max-w-full cursor-pointer group/scrubber py-2 pointer-events-auto ${isScrubbing ? "cursor-grabbing" : ""}`}
              onMouseDown={handleScrubMouseDown}
              onMouseMove={onScrubberMouseMove}
              onMouseLeave={onScrubberMouseLeave}
            >
              {heatmap.length > 1 && scrubDuration > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-[calc(0.5rem+13px)] h-5">
                  <ScrubHeatmap
                    points={heatmap}
                    percentForTime={loopPercentForTime}
                    playedPercent={playedBarPercent}
                    visible={isHoveringScrubber || isScrubbing}
                  />
                </div>
              )}
              {chapters && chapters.length >= 2 && (duration > 0 || file.duration > 0) ? (
                <ChapterScrubber
                  chapters={chapters}
                  duration={duration > 0 ? duration : file.duration}
                  currentTime={currentTime}
                  bufferedPercent={buffered}
                  playedPercent={playedBarPercent}
                  hoverPercent={isHoveringScrubber ? scrubberHoverPos : null}
                  isHovering={isHoveringScrubber}
                  isScrubbing={isScrubbing}
                  scrubberThumbs={scrubberThumbs}
                  formatTime={formatTime}
                  overlay={settings.sponsorBlockEnabled ? sponsorBlock.scrubOverlay : undefined}
                  mostReplayed={mostReplayed}
                  loopRange={sectionLoop?.end != null ? { start: sectionLoop.start, end: sectionLoop.end } : null}
                />
              ) : (
                <div className="relative flex h-3 w-full items-end overflow-visible">
                  <div
                    className={`rf-scrub-groove h-1.5 w-full origin-bottom rounded-full relative transition-transform duration-150 ${isScrubbing || isHoveringScrubber ? "scale-y-[2]" : ""} overflow-hidden`}
                  >
                    {settings.sponsorBlockEnabled && scrubDuration > 0 && sponsorBlock.scrubOverlay && (
                      <SponsorBlockScrubOverlay duration={scrubDuration} overlay={sponsorBlock.scrubOverlay} />
                    )}
                    <div className="rf-scrub-buffered absolute top-0 left-0 h-full rounded-full" style={{ width: `${buffered}%` }} />
                    {isHoveringScrubber && (
                      <div className="rf-scrub-hover absolute top-0 left-0 h-full rounded-full pointer-events-none" style={{ width: `${scrubberHoverPos}%` }} />
                    )}
                    <div className="rf-scrub-played absolute top-0 left-0 h-full rounded-full" style={{ width: `${playedBarPercent}%` }} />
                    {sectionLoop?.end != null && scrubDuration > 0 && (
                      <div
                        className="rf-scrub-loop-band absolute inset-y-0 pointer-events-none"
                        style={{
                          left: `${(sectionLoop.start / scrubDuration) * 100}%`,
                          width: `${((sectionLoop.end - sectionLoop.start) / scrubDuration) * 100}%`,
                        }}
                      />
                    )}
                  </div>
                  <div
                    className="rf-scrub-knob absolute w-3.5 h-3.5 rounded-full pointer-events-none z-20"
                    style={{
                      left: `${playedBarPercent}%`,
                      bottom: isHoveringScrubber || isScrubbing ? 6 : 3,
                      transform: `translate(-50%, 50%) scale(${isHoveringScrubber || isScrubbing ? 1 : 0})`,
                    }}
                  />
                  {isHoveringScrubber && isFinite(duration) && duration > 0 && (
                    <AnimatePresence>
                      <ScrubHoverPreview
                        hoverTimeSec={(scrubberHoverPos / 100) * duration}
                        duration={duration}
                        spritePaths={scrubberThumbs}
                        formatTime={formatTime}
                        cursorPercent={scrubberHoverPos}
                        sbOverlay={
                          settings.sponsorBlockEnabled
                            ? sponsorBlock.scrubOverlay
                            : undefined
                        }
                        mostReplayed={mostReplayed}
                      />
                    </AnimatePresence>
                  )}
                </div>
              )}
              {sectionLoop && scrubDuration > 0 && (
                <div className="pointer-events-none absolute inset-x-0 bottom-2 top-2">
                  <ScrubLoopRange
                    loop={sectionLoop}
                    percentForTime={loopPercentForTime}
                    timeForClientX={loopTimeForClientX}
                    onChange={setSectionLoop}
                    formatTime={formatTime}
                    expandedAt={loopMarkerExpandedAt}
                  />
                </div>
              )}
            </div>

            {/* Controls */}
            <div className="relative z-30 mt-2 pointer-events-auto min-w-0">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0 shrink">
                  <Tooltip text={isPaused ? "Play" : "Pause"}>
                    <button
                      type="button"
                      onClick={togglePlay}
                      className={playerBarSoloBtnClass}
                    >
                      <PlayPauseMorphIcon playing={!isPaused} size={22} />
                    </button>
                  </Tooltip>

                  <Tooltip text={isMuted ? "Unmute" : "Mute"} className="shrink-0">
                    <PlayerBarVolumeBubble
                      muted={isMuted}
                      volume={volume}
                      isDragging={isVolumeDragging}
                      onToggleMute={() => setMuted(!isMuted)}
                      onVolume={changeVolume}
                      onDragChange={setIsVolumeDragging}
                      icon={<VolumeIconCmp className={volumeIconClass} />}
                    />
                  </Tooltip>

                  <PlayerBarTextBubble className="hidden sm:inline-flex">
                    {formatTime(currentTime)} / {isFinite(duration) ? formatTime(duration) : "0:00"}
                  </PlayerBarTextBubble>

                  {activeChapter && (
                    <PlayerBarTextBubble
                      className="hidden sm:inline-flex max-w-[220px]"
                      onClick={jumpNextChapter}
                      disabled={chapters != null && activeChapter.index >= chapters.length - 1}
                    >
                      <span className="truncate">{activeChapter.chapter.title}</span>
                      <ChevronRight className="ml-0.5 w-4 h-4 shrink-0" />
                    </PlayerBarTextBubble>
                  )}
                </div>

                <PlayerBarGroupBubble>
                  <Tooltip text="Rewind 15s">
                    <PlayerBarInnerButton onClick={() => skip(-15)}>
                      <Icon icon="tabler:rewind-backward-15" width={20} />
                    </PlayerBarInnerButton>
                  </Tooltip>
                  <Tooltip text="Forward 15s">
                    <PlayerBarInnerButton onClick={() => skip(15)}>
                      <Icon icon="tabler:rewind-forward-15" width={20} />
                    </PlayerBarInnerButton>
                  </Tooltip>
                  <Tooltip text="Loop">
                    <PlayerBarInnerButton
                      onClick={() => cycleLoopMode()}
                      className={loopMode !== "off" ? "text-[color:var(--accent)]" : ""}
                    >
                      <LoopModeSwapIcon mode={loopMode} size={18} />
                    </PlayerBarInnerButton>
                  </Tooltip>
                  {!audioDelegated && (
                    <Tooltip
                      text={
                        !sectionLoop
                          ? "Loop a section: set start"
                          : sectionLoop.end == null
                            ? "Set loop end"
                            : "Stop section loop"
                      }
                    >
                      <PlayerBarInnerButton
                        onClick={cycleSectionLoop}
                        className={sectionLoop ? "text-[color:var(--accent)]" : ""}
                      >
                        <Brackets className={`w-[18px] h-[18px] ${sectionLoop && sectionLoop.end == null ? "opacity-60" : ""}`} />
                      </PlayerBarInnerButton>
                    </Tooltip>
                  )}
                  <div className="relative">
                    <Tooltip text="Playback speed">
                      <PlayerBarInnerButton
                        onClick={() => { setShowSpeedMenu((s) => !s); setShowPlayerMoreMenu(false); }}
                        className={showSpeedMenu ? "bg-white/[0.11]" : ""}
                      >
                        <SpeedIcon speed={playbackSpeed} className="w-4 h-4" />
                      </PlayerBarInnerButton>
                    </Tooltip>
                    <AnimatePresence>
                      {showSpeedMenu && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.95 }}
                          transition={{ duration: 0.15 }}
                          className="absolute bottom-full mb-2 right-0 bg-[#282828] rounded-xl overflow-hidden shadow-2xl min-w-[120px] z-[110] py-1"
                        >
                          {PLAYBACK_SPEEDS.map((speed) => (
                            <button
                              key={speed}
                              type="button"
                              onClick={() => { setPlaybackSpeed(speed); setShowSpeedMenu(false); }}
                              className={`w-full px-4 py-2 text-left text-[13px] font-medium transition-colors ${
                                playbackSpeed === speed ? "text-white bg-white/10" : "text-white/70 hover:bg-white/10 hover:text-white"
                              }`}
                            >
                              {speed === 1 ? "Normal" : `${speed}`}
                            </button>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <div className="relative">
                    <Tooltip text="More controls">
                      <PlayerBarInnerButton
                        onClick={() => { setShowPlayerMoreMenu((s) => !s); setShowSpeedMenu(false); setShowTranscriptMenu(false); }}
                        className={showPlayerMoreMenu || showPlaylist ? "bg-white/[0.11]" : ""}
                      >
                        <Ellipsis className="w-4 h-4" />
                      </PlayerBarInnerButton>
                    </Tooltip>
                    <AnimatePresence>
                      {showPlayerMoreMenu && (
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.95 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.95 }}
                          transition={{ duration: 0.15 }}
                          className="absolute bottom-full mb-2 right-0 bg-[#282828] rounded-xl overflow-hidden shadow-2xl min-w-[220px] z-[110] py-1"
                        >
                          {file.sourceId && settings.sponsorBlockEnabled && (
                            <button
                              type="button"
                              onClick={() => {
                                sponsorBlock.refreshSegments();
                                setShowPlayerMoreMenu(false);
                              }}
                              className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white flex items-center gap-2"
                            >
                              <Icon icon="mdi:refresh" width={16} /> Refresh SponsorBlock
                            </button>
                          )}
                          {file.sourceId && settings.sponsorBlockEnabled && (
                            <div className="my-1 border-t border-white/10" />
                          )}
                          {chapters && (
                            <>
                              <button type="button" onClick={() => { jumpPrevChapter(); setShowPlayerMoreMenu(false); }} className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white flex items-center gap-2">
                                <Icon icon="tabler:chevron-left-pipe" width={16} /> Previous chapter
                              </button>
                              <button
                                type="button"
                                onClick={() => { jumpNextChapter(); setShowPlayerMoreMenu(false); }}
                                disabled={activeChapter != null && activeChapter.index >= chapters.length - 1}
                                className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white disabled:opacity-40 flex items-center gap-2"
                              >
                                <Icon icon="tabler:chevron-right-pipe" width={16} /> Next chapter
                              </button>
                              <div className="my-1 border-t border-white/10" />
                            </>
                          )}
                          {prevInFolder && (
                            <button type="button" onClick={() => { setPlayingFile(prevInFolder); setShowPlayerMoreMenu(false); }} className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white flex items-center gap-2">
                              <SkipBack className="w-4 h-4" /> Previous in folder
                            </button>
                          )}
                          {nextInFolder && (
                            <button type="button" onClick={() => { setPlayingFile(nextInFolder); setShowPlayerMoreMenu(false); }} className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white flex items-center gap-2">
                              <SkipForward className="w-4 h-4" /> Next in folder
                            </button>
                          )}
                          {(prevInFolder || nextInFolder) && <div className="my-1 border-t border-white/10" />}
                          <button
                            type="button"
                            onClick={() => { setShowPlaylist(!showPlaylist); setShowPlayerMoreMenu(false); }}
                            className={`w-full px-3 py-2 text-left text-[11px] font-bold hover:bg-white/5 flex items-center gap-2 ${showPlaylist ? "text-[color:var(--accent)]" : "text-stone-300 hover:text-white"}`}
                          >
                            <Layers className="w-4 h-4" /> Up next
                          </button>
                          {!audioOnly && (
                            <button
                              type="button"
                              onClick={() => { toggleCommentsPanel(); setShowPlayerMoreMenu(false); }}
                              className={`w-full px-3 py-2 text-left text-[11px] font-bold hover:bg-white/5 flex items-center gap-2 ${commentsActive ? "text-[color:var(--accent)]" : "text-stone-300 hover:text-white"}`}
                            >
                              <MessageSquare className="w-4 h-4" /> Description and comments
                            </button>
                          )}
                          {subtitleTracks.length > 0 && (
                            <>
                              <div className="my-1 border-t border-white/10" />
                              <button
                                type="button"
                                onClick={() => setShowTranscriptMenu((s) => !s)}
                                className="w-full px-3 py-2 text-left text-[11px] font-bold text-stone-300 hover:bg-white/5 hover:text-white flex items-center gap-2"
                              >
                                <Icon icon="tabler:file-text" className="w-4 h-4" /> Copy Transcript
                              </button>
                              <AnimatePresence initial={false}>
                                {showTranscriptMenu && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.2, ease: "easeOut" }}
                                    className="relative px-2 pb-2 space-y-0.5 overflow-hidden"
                                  >
                                    <div className="absolute top-[10px] bottom-[10px] left-5 w-px bg-white/10 pointer-events-none" />
                                    {([["plain", "Plain text"], ["timestamped", "With timestamps"], ["markdown", TRANSCRIPT_BY_CHAPTER_LABEL]] as const).filter(([v]) => v !== "markdown" || hasTranscriptChapters(file)).map(([variant, label]) => (
                                      <button
                                        key={variant}
                                        type="button"
                                        onClick={() => {
                                          const rawTrack = subtitleRawTracksRef.current.find((t) => t.lang === selectedSubtitleLang);
                                          const trackPath = rawTrack?.src ?? file.subtitlePath ?? undefined;
                                          void copyTranscriptForFile(file, variant as TranscriptVariant, trackPath);
                                          setShowPlayerMoreMenu(false);
                                          setShowTranscriptMenu(false);
                                        }}
                                        className="w-full pl-6 pr-2 py-1.5 rounded-lg text-[10px] font-black text-left text-stone-500 hover:text-white transition-colors"
                                      >
                                        {label}
                                      </button>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </>
                          )}
                          {!audioOnly && subtitleTracks.length > 0 && (
                            <>
                              <div className="my-1 border-t border-white/10" />
                              <button
                                type="button"
                                onClick={() => {
                                  if (subtitleTracks.length === 1) {
                                    const only = subtitleTracks[0];
                                    if (isSubtitlesEnabled) {
                                      setIsSubtitlesEnabled(false);
                                      onSubtitleToggle?.(false);
                                    } else {
                                      setSelectedSubtitleLang(only.lang);
                                      setIsSubtitlesEnabled(true);
                                      void updateSetting("subtitlePreferredLang", only.lang);
                                      onSubtitleToggle?.(true);
                                    }
                                    setShowPlayerMoreMenu(false);
                                  } else {
                                    setShowSubtitleMenu((s) => !s);
                                  }
                                }}
                                className={`w-full px-3 py-2 text-left text-[11px] font-bold hover:bg-white/5 flex items-center gap-2 ${isSubtitlesEnabled ? "text-[color:var(--accent)]" : "text-stone-300 hover:text-white"}`}
                              >
                                <Icon icon="streamline-ultimate:subtitles" className="w-4 h-4" /> Subtitles
                              </button>
                              <AnimatePresence initial={false}>
                                {showSubtitleMenu && subtitleTracks.length > 1 && (
                                  <motion.div
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: "auto", opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.2, ease: "easeOut" }}
                                    className="px-2 pb-2 space-y-0.5 overflow-hidden"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => { setIsSubtitlesEnabled(false); onSubtitleToggle?.(false); setShowSubtitleMenu(false); }}
                                      className={`w-full px-2 py-1.5 rounded-lg text-[10px] font-black text-left ${!isSubtitlesEnabled ? "bg-white/10 text-white" : "text-stone-500 hover:text-white"}`}
                                    >
                                      Off
                                    </button>
                                    {subtitleTracks.map((track) => (
                                      <button
                                        key={track.lang + track.src}
                                        type="button"
                                        onClick={() => {
                                          setSelectedSubtitleLang(track.lang);
                                          setIsSubtitlesEnabled(true);
                                          void updateSetting("subtitlePreferredLang", track.lang);
                                          onSubtitleToggle?.(true);
                                          setShowSubtitleMenu(false);
                                          setShowPlayerMoreMenu(false);
                                        }}
                                        className={`w-full px-2 py-1.5 rounded-lg text-[10px] font-black text-left truncate ${isSubtitlesEnabled && selectedSubtitleLang === track.lang ? "bg-white/10 text-white" : "text-stone-500 hover:text-white"}`}
                                      >
                                        {track.label}
                                      </button>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                  <Tooltip text="Mini player">
                    <PlayerBarInnerButton onClick={handlePopOut}>
                      <Icon icon="material-symbols:ad-group-outline" className="w-4 h-4" />
                    </PlayerBarInnerButton>
                  </Tooltip>
                  {!audioOnly && (
                    <Tooltip text="Description and comments">
                      <PlayerBarInnerButton
                        onClick={toggleCommentsPanel}
                        className={commentsActive ? "text-[color:var(--accent)]" : ""}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </PlayerBarInnerButton>
                    </Tooltip>
                  )}
                  <Tooltip text={isFullscreen ? "Exit fullscreen" : "Fullscreen"}>
                    <PlayerBarInnerButton onClick={toggleFullscreen}>
                      {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                    </PlayerBarInnerButton>
                  </Tooltip>
                </PlayerBarGroupBubble>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
    </MainPlaybackProvider>
  );
});

/**
 * Store-driven shell: `playingFile` can go null (e.g. mini emits `stop-playback` before React drops this
 * subtree). Outer only subscribes to `playingFile`; all heavy hooks live in {@link PlayerViewWithFile}.
 */
export const PlayerView = forwardRef<PlayerViewHandle, PlayerViewProps>(function PlayerView(props, ref) {
  const file = useRuforgeStore((s) => s.playingFile);
  if (!file) return null;
  return <PlayerViewWithFile ref={ref} file={file} {...props} />;
});
