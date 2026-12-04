import { useMiniAutoGhost, useMiniArrange } from "@games";
import { memo, useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Icon } from "@iconify/react";
import { invoke, convertFileSrc } from "@tauri-apps/api/core";
import { listen, emit } from "@tauri-apps/api/event";
import { getCurrentWindow, LogicalSize } from "@tauri-apps/api/window";
import { setMiniWindowFocused } from "./appWindowFocus";
import {
  closeVideoMiniFromMini,
  emitVideoMiniTeardown,
} from "./lib/mainPlaybackClaim";
import { emitActivityHandoffSync } from "./lib/activityHandoffSync";
import { registerVideoMiniHandoffSink } from "./lib/videoMiniHandoffBridge";
import {
  runPlayerHotkeyAction,
  usePlayerKeyboardShortcuts,
  type PlayerKeyboardShortcutHandlers,
} from "./hooks/usePlayerKeyboardShortcuts";
import { installHotkeyStorageSync } from "./hooks/useHotkeys";
import { useSystemShortcuts, type SystemShortcut } from "./hooks/useSystemShortcuts";
import { formatChord, GHOST_PLAYBACK_ACTIONS, resolveBindings } from "./lib/hotkeys";
import type { DesktopIslandControl } from "./lib/desktopIslandBridge";
import { listenPrivateQueue } from "./lib/privateMailbox";
import { useRuforgeStore } from "./store/ruforgeStore";
import {
  PlayerCenterFeedback,
  usePlayerCenterFeedback,
} from "./components/player/PlayerCenterFeedback";
import { PlayerSkipFlash, useSkipFlash } from "./components/player/PlayerSkipFlash";
import { FreezeZoomPill } from "./components/player/FreezeZoomPill";
import { useFreezeFrameZoom } from "./hooks/useFreezeFrameZoom";
import { HoverMarqueeText } from "./components/music/HoverMarqueeText";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import logo from "./assets/ruforgeAppIcon.png";
import {
  Volume2,
  VolumeX,
  Volume1,
  Pin,
  Video,
  ExternalLink,
  Speaker,
  Layers,
  Ghost,
  ScrollText,
} from "lucide-react";
import { DescriptionText } from "./components/player/DescriptionText";
import { useVideoDescription } from "./hooks/useVideoDescription";
import { chaptersFromDescription } from "./lib/videoDescription";
import { PlayPauseMorphIcon } from "@/components/ui/PlayPauseMorphIcon";
import { LoopModeSwapIcon } from "@/components/ui/LoopModeSwapIcon";
import { MediaFile, GalleryEntry, PlaylistCollection } from "./types";
import type { LibrarySnapshot } from "./lib/libraryConfig";
import { hydratePlatformDefaultPaths, isWindowsPlatform } from "./platformPaths";

import { ScrubHoverPreview } from "./components/player/ScrubHoverPreview";
import { useScrubberThumbs } from "./useScrubberThumbs";
import { useScrubberHover } from "./hooks/useScrubberHover";
import {
  readResumeSeconds,
  RESUME_REWIND_SEC,
  writePlaybackPos,
  getPlaybackThumbnailBar,
} from "./playbackStorage";
import {
  type LoopMode,
  cycleLoopMode,
  loopModeAriaLabel,
  readLoopModeForPath,
  resolveLoopModeForPlay,
  writeLoopModeForPath,
} from "./playbackLoopStorage";
import { readInitialPlayerLoopModeFromLs, writePlayerLoopModeToLs } from "./store/types";
import { readPlaybackSpeed, writePlaybackSpeed } from "./playbackSpeedStorage";
import { useVolumeLeveler } from "./playback/loudness/volumeLeveler";
import { extractProminentColorFromPath, hexIsNearBlackOrWhite } from "./prominentColor";
import { useVideoAmbientBackdrop } from "./useVideoAmbientBackdrop";
import type { PlayInMiniPayload, SendToMainPayload } from "./playerHandoff";
import { ensurePostersForFiles, filesMissingPoster } from "./posterBackfill";
import { isAudioOnlyPath } from "./mediaKind";
import {
  closeVideoWatchSession,
  onVideoWatchTick,
  syncVideoWatchSession,
} from "./lib/videoWatchActivity";
import { filterMainLibraryEntries } from "./mainLibraryFilter";
import {
  readAudioAutoAdvanceFolder,
  readAudioPrefetchNext,
} from "./audioPlaybackPrefs";
import {
  VIDEO_END_CARDS_DIM,
  VIDEO_END_CARDS_HOVER_DIM,
  endScreenFadeGain,
  endScreenFadeProgress,
  pickVideoEndScreenSuggestions,
  videoEndCardsLeadSec,
  videoEndFadeSec,
} from "./videoEndScreenSuggestions";
import { VideoEndScreen, type VideoEndScreenPhase } from "./components/VideoEndScreen";
import { applyMediaOutputState } from "./applyMediaOutputState";
import {
  chapterAtTime,
  nextChapterIndex,
  normalizeChapters,
  prevChapterIndex,
  timeForScrubberClientX,
  timeForScrubberPercent,
  type NormalizedChapter,
} from "./chapters";
import { ChapterScrubber } from "./components/player/ChapterScrubber";
import { GhostChapterEdge, GhostChapterReadout } from "./components/player/GhostChapterHud";
import {
  crossedChapterEnd,
  ghostChapterDoneReadout,
  ghostChapterReadout,
  ghostEdgeLayout,
} from "./lib/ghostHud";
import { SponsorBlockScrubOverlay } from "./components/player/SponsorBlockScrubOverlay";
import { SponsorBlockSkipButton } from "./components/player/SponsorBlockSkipButton";
import { useSponsorBlockPlayback } from "./hooks/useSponsorBlockPlayback";
import type { SponsorBlockSkipCategory } from "./sponsorBlock";
import { loadMergedSettings, type RuforgeSettings } from "./store/types";
import { syncRuforgeAccentCss, syncRuforgeVideoPalette } from "./accentCss";
import {
  fetchSubtitleTracks,
  readSubtitlePreferredLang,
  revokeSubtitleBlobSrcs,
  subtitleTracksWithBlobSrc,
  syncVideoTextTrackModes,
  writeSubtitlePreferredLang,
  type SubtitleTrack,
} from "./localVideoSubtitles";
import { useSubtitleCueOverlay } from "./useSubtitleCueOverlay";
import { formatDuration } from "./components/downloader/downloaderFormat";
import { EdgeSquishScroll } from "./components/ui/EdgeSquishScroll";
import { Slider } from "./components/ui/Slider";

const SPONSORBLOCK_STUB_FILE: MediaFile = {
  name: "",
  path: "",
  size: 0,
  created: 0,
  duration: 0,
  thumbnailPath: null,
  ruforgePosterPath: null,
  subtitlePath: null,
  chapters: null,
  downloadMetadataHint: null,
  sourceUrl: null,
  sourceId: null,
};

const Waveform = ({ isPaused, mutedBars }: { isPaused: boolean; mutedBars?: boolean }) => {
  const playingPaths1 = [
    "M12,1.5 C18,0.5 22.5,6 23.5,12 C24.5,18 19,23.5 12,23 C5,22.5 0.5,18.5 1.5,12 C2.5,5.5 6,2.5 12,1.5 Z",
    "M12,2.5 C16,1.5 20,4.5 22,9 C24,13.5 24,19 19,21.5 C14,24 8,24 4.5,20 C1,16 1.5,10.5 4,6 C6.5,1.5 8,3.5 12,2.5 Z",
    "M12,1 C17.5,2.5 21,5 21.5,11 C22,17 19.5,21.5 13,23 C6.5,24.5 2,21.5 1.5,15 C1,8.5 6.5,-0.5 12,1 Z"
  ];
  
  const playingPaths2 = [
    "M12,1 C6.5,-0.5 2,2.5 1.5,8 C1,13.5 5.5,18.5 12,19 C18.5,19.5 23,15.5 22.5,9 C22,2.5 17.5,2.5 12,1 Z",
    "M12,2 C8,1 3.5,4 2,8.5 C0.5,13 1,18.5 6,21 C11,23.5 17,23 20.5,19 C24,15 23,9.5 20.5,5 C18,0.5 16,3 12,2 Z",
    "M12,1.5 C6.5,0.5 2.5,6 1.5,12 C0.5,18 6,23.5 12,23 C18,22.5 22.5,18.5 21.5,12 C20.5,5.5 18,2.5 12,1.5 Z"
  ];

  const idlePaths1 = [
    "M12,2 C17,2 22,7 22,12 C22,17 17,22 12,22 C7,22 2,17 2,12 C2,7 7,2 12,2 Z",
    "M12,2.5 C16.5,2 21.5,7.5 21,12 C20.5,16.5 16.5,21.5 12,21.5 C7.5,21.5 2.5,16.5 3,12 C3.5,7.5 7.5,3 12,2.5 Z",
    "M12,2 C17,2 22,7 22,12 C22,17 17,22 12,22 C7,22 2,17 2,12 C2,7 7,2 12,2 Z"
  ];

  const fillClass = mutedBars ? "fill-white/60" : "fill-[color:var(--accent)]";

  return (
    <div className="relative flex items-center justify-center w-9 h-9 shrink-0">
      {/* Animated Ambient Glow */}
      <motion.div 
        animate={{
          scale: isPaused ? [0.95, 1.05, 0.95] : [1, 1.3, 0.95, 1.2, 1],
          opacity: isPaused ? 0.2 : [0.3, 0.6, 0.4, 0.7, 0.3]
        }}
        transition={{
          duration: isPaused ? 3 : 1.5,
          repeat: Infinity,
          ease: "easeInOut"
        }}
        className="absolute inset-1.5 rounded-full bg-[color:var(--accent)] opacity-40 pointer-events-none"
        style={{ filter: "blur(8px)" }}
      />

      {/* Outer Morphing Fluid Layer (Semi-transparent, slower/counter-rotated) */}
      <svg viewBox="0 0 24 24" className={`absolute inset-1.5 w-6 h-6 ${fillClass} opacity-30`}>
        <motion.path
          key={isPaused ? 'paused' : 'playing'}
          animate={{
            d: isPaused ? idlePaths1 : playingPaths2,
            rotate: isPaused ? 0 : -360
          }}
          transition={{
            d: { duration: isPaused ? 4 : 2.2, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" },
            rotate: { duration: 15, repeat: Infinity, ease: "linear" }
          }}
        />
      </svg>

      {/* Inner Morphing Fluid Layer (Prominent, faster) */}
      <svg viewBox="0 0 24 24" className={`relative w-[22px] h-[22px] ${fillClass} opacity-85 drop-shadow-md`}>
        <motion.path
          key={isPaused ? 'paused' : 'playing'}
          animate={{
            d: isPaused ? idlePaths1 : playingPaths1,
            rotate: isPaused ? 0 : 360
          }}
          transition={{
            d: { duration: isPaused ? 3 : 1.6, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" },
            rotate: { duration: 12, repeat: Infinity, ease: "linear" }
          }}
        />
      </svg>
    </div>
  );
};

const getArtistName = (file: MediaFile | null) => {
  if (!file) return "";
  if (file.downloadMetadataHint) {
    try {
      const parsed = JSON.parse(file.downloadMetadataHint);
      if (parsed.uploader) return parsed.uploader;
      if (parsed.channel) return parsed.channel;
      if (parsed.artist) return parsed.artist;
    } catch {
      // Ignore invalid JSON format hints (like "opus · ~137 kb/s")
    }
  }
  if (file.name.includes(" - ")) {
    return file.name.split(" - ")[0].trim();
  }
  return "";
};

const getTrackTitle = (file: MediaFile | null) => {
  if (!file) return "";
  if (file.name.includes(" - ")) {
    return file.name.split(" - ").slice(1).join(" - ").trim();
  }
  return file.name;
};

/** Max mini window size while browsing the in-player Video Library (no active file). */
const VIDEO_LIBRARY_MAX_WIDTH = 430;
const VIDEO_LIBRARY_MAX_HEIGHT = 275;

function MiniVolumeIcon({
  size,
  muted,
  volumePercent,
  className,
}: {
  size: number;
  muted: boolean;
  volumePercent: number;
  className?: string;
}) {
  if (muted || volumePercent <= 0) {
    return <VolumeX size={size} className={className} />;
  }
  if (volumePercent < 50) {
    return <Volume1 size={size} className={className} />;
  }
  return <Volume2 size={size} className={className} />;
}

const Tooltip = ({ text, children, disabled = false }: { text: string; children: React.ReactNode; disabled?: boolean }) => {
  if (disabled) return <>{children}</>;
  return (
    <div className="relative flex flex-col items-center" data-tooltip={text}>
      {children}
    </div>
  );
};

const MarqueeText = ({
  text,
  className,
  layoutKey,
}: {
  text: string;
  className?: string;
  /** Bumps overflow measurement when surrounding layout changes (e.g. tiny sidebar). */
  layoutKey?: boolean | number | string;
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);
  const [shouldMarquee, setShouldMarquee] = useState(false);

  useEffect(() => {
    const check = () => {
      if (containerRef.current && textRef.current) {
        const isOverflowing = textRef.current.offsetWidth > containerRef.current.offsetWidth;
        setShouldMarquee(isOverflowing);
      }
    };
    check();
    // A small delay to ensure layout is stable
    const t = setTimeout(check, 100);
    window.addEventListener('resize', check);
    return () => {
      clearTimeout(t);
      window.removeEventListener('resize', check);
    };
  }, [text, layoutKey]);

  return (
    <div ref={containerRef} className={`${className} overflow-hidden whitespace-nowrap`}>
      <div className={`flex w-max ${shouldMarquee ? "animate-marquee" : ""}`}>
        <span ref={textRef} className={shouldMarquee ? "pr-12" : ""}>{text}</span>
        {shouldMarquee && <span className="pr-12">{text}</span>}
      </div>
    </div>
  );
};

const MediaStripCard = memo(function MediaStripCard({
  title,
  poster,
  playlistCount,
  file,
  active,
  onSelect,
  fluid = false,
}: {
  title: string;
  poster: string | null | undefined;
  playlistCount: number | null;
  file: MediaFile;
  active: boolean;
  onSelect: (file: MediaFile) => void;
  /** Fill a grid cell instead of the fixed strip width. */
  fluid?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const bar = playlistCount == null ? getPlaybackThumbnailBar(file.path, file.duration) : null;

  return (
    <button
      type="button"
      onClick={() => onSelect(file)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`group flex shrink-0 flex-col gap-1.5 rounded-xl p-1 text-left transition-colors duration-150 hover:bg-white/[0.05] ${fluid ? "w-full min-w-0" : "w-32"}`}
    >
      <span
        data-squish-cover
        className={`rf-art-clip relative block aspect-video w-full bg-[color:var(--rf-field)] transition-[opacity,transform] duration-150 [--rf-art-r:8px] ${
          active || fluid ? "" : "opacity-70 group-hover:opacity-100"
        }`}
      >
        {poster ? (
          <img
            src={convertFileSrc(poster)}
            alt=""
            loading="lazy"
            decoding="async"
            draggable={false}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : playlistCount != null ? (
          <Layers size={16} className="absolute inset-0 m-auto text-stone-600" aria-hidden />
        ) : (
          <Video size={16} className="absolute inset-0 m-auto text-stone-600" strokeWidth={1.5} aria-hidden />
        )}
        {playlistCount != null && (
          <span className="absolute right-1 top-1 inline-flex items-center gap-0.5 rounded bg-black/75 px-1 py-px text-[9px] font-semibold tabular-nums text-white">
            <Layers size={9} aria-hidden />
            {playlistCount}
          </span>
        )}
        {file.duration > 0 && playlistCount == null && (
          <span className="absolute bottom-1 right-1 rounded bg-black/75 px-1 py-px text-[9px] font-semibold tabular-nums text-white">
            {formatDuration(file.duration)}
          </span>
        )}
        {bar?.show && (
          <span className="absolute inset-x-0 bottom-0 h-0.5 bg-white/20">
            <span className="block h-full bg-[color:var(--accent)]" style={{ width: `${bar.widthPct}%` }} />
          </span>
        )}
        {active && (
          <span className="absolute inset-0 flex items-center justify-center bg-black/45">
            <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[color:var(--accent)]">
              Playing
            </span>
          </span>
        )}
      </span>
      <HoverMarqueeText
        text={title}
        active={hovered}
        className={`px-0.5 text-[11px] font-medium leading-tight ${active ? "text-[color:var(--accent)]" : "text-stone-200"}`}
      />
    </button>
  );
});

export default function MiniPlayer() {
  const [defaultAccent, setDefaultAccent] = useState("#EDCF9B");

  const [settings, setSettings] = useState<RuforgeSettings>(() => loadMergedSettings());

  useEffect(() => {
    installHotkeyStorageSync();
    const refresh = () => setSettings(loadMergedSettings());
    const onStorage = (e: StorageEvent) => {
      if (e.key === "ruforge-settings") refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    try {
      const hex =
        typeof settings.accentColor === "string" ? settings.accentColor : "#EDCF9B";
      setDefaultAccent(hex);
      syncRuforgeAccentCss(hex);
    } catch {
      syncRuforgeAccentCss("#EDCF9B");
    }
  }, [settings.accentColor]);

  useEffect(() => {
    const unlisten = getCurrentWindow().onCloseRequested(() => {
      emitVideoMiniTeardown();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    // Transparent window requires transparent ancestors so clip-path corners show desktop.
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const root = document.getElementById("root");
    if (root) root.style.background = "transparent";
  }, []);

  useEffect(() => {
    void hydratePlatformDefaultPaths();
  }, []);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    document.addEventListener("dragover", onDragOver, { passive: false });
    return () => document.removeEventListener("dragover", onDragOver);
  }, []);

  const [playingFile, setPlayingFile] = useState<MediaFile | null>(null);
  const coverArtSrc = playingFile?.thumbnailPath ?? playingFile?.ruforgePosterPath;
  const playingAudioOnly = Boolean(playingFile && isAudioOnlyPath(playingFile.path));

  const [isPaused, setIsPaused] = useState(false);
  const [endScreen, setEndScreen] = useState<{
    phase: VideoEndScreenPhase;
    suggestions: MediaFile[];
    autoplayArmed: boolean;
  } | null>(null);
  const [endDimOpacity, setEndDimOpacity] = useState(0);
  const [endCardHovered, setEndCardHovered] = useState(false);
  const [endCardsHidden, setEndCardsHidden] = useState(false);
  const endFadeGainRef = useRef(1);
  const endSuggestionsForPathRef = useRef<{
    path: string;
    suggestions: MediaFile[];
  } | null>(null);
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const { hoverPercent: scrubHoverPercent, isHovering: isScrubHovering, onMouseMove: onScrubberMouseMove, onMouseLeave: onScrubberMouseLeave, setHoverPercentDirect } = useScrubberHover();
  const hoverProgress = isScrubHovering ? scrubHoverPercent / 100 : null;
  const [scrubPreviewRatio, setScrubPreviewRatio] = useState<number | null>(null);
  const [isCursorVisible, setIsCursorVisible] = useState(true);
  const [isHovering, setIsHovering] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    const handlePointerUp = () => setIsDragging(false);
    const handleBlur = () => setIsDragging(false);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);
  const cursorTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [winSize, setWinSize] = useState({ width: window.innerWidth, height: window.innerHeight });

  useEffect(() => {
    const handleResize = () => {
      setWinSize({ width: window.innerWidth, height: window.innerHeight });
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  const isCompactMode = winSize.height < 180;
  const isMicroMode = isCompactMode && winSize.height <= 135 && winSize.height > 85;
  const isTinyMode = isCompactMode && winSize.height <= 85;
  const isSmallMode = (winSize.width < 450 || winSize.height < 300) && !isCompactMode;
  const isLargeMode = !isSmallMode && !isCompactMode;
  const isNarrow = winSize.width < 400;
  const isMini = winSize.width < 340;
  
  // Hover sidebar slots are 24px each; a third slot only fits once the window is tall enough.
  const sidebarShowsBack = isMicroMode && winSize.height >= 100;
  const isUltraCompact = isCompactMode && winSize.width < 250;
  const isSuperUltraCompact = isCompactMode && winSize.width < 210;

  const buttonSpacing = isSuperUltraCompact 
    ? "space-x-0.5" 
    : isUltraCompact 
    ? "space-x-1" 
    : "space-x-2.5";

  const playBtnSize = isUltraCompact ? "w-7 h-7" : "w-9 h-9";
  const playIconSize = isUltraCompact ? 14 : 18;

  const controlBtnSize = isUltraCompact ? "w-6 h-6" : "w-7 h-7";
  const controlIconWidth = isUltraCompact ? 14 : 16;
  const rewindForwardIconWidth = isUltraCompact ? 14 : 18;

  const outerBtnSize = isUltraCompact ? "w-6 h-6" : "w-8 h-8";
  const outerIconSize = isUltraCompact ? 14 : 16;

  useEffect(() => {
    if (!isSmallMode && playingFile && !playingAudioOnly) return;
    if (!coverArtSrc) {
      syncRuforgeAccentCss(defaultAccent);
      return;
    }
    void extractProminentColorFromPath(coverArtSrc).then((color) => {
      const picked = color && !hexIsNearBlackOrWhite(color) ? color : defaultAccent;
      syncRuforgeAccentCss(picked);
    });
  }, [coverArtSrc, defaultAccent, isSmallMode, playingFile, playingAudioOnly]);

  useEffect(() => {
    const handleMouseMove = () => {
      setIsCursorVisible(true);
      if (cursorTimeout.current) clearTimeout(cursorTimeout.current);
      cursorTimeout.current = setTimeout(() => setIsCursorVisible(false), 2000);
    };

    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (cursorTimeout.current) clearTimeout(cursorTimeout.current);
    };
  }, []);

  const [isPinned, setIsPinned] = useState(() => localStorage.getItem("miniplayer-pinned") === "true");
  /** Click-through overlay; never persisted, so every launch starts off. */
  const [ghostMode, setGhostMode] = useState(false);
  const ghostModeRef = useRef(false);
  ghostModeRef.current = ghostMode;
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [controlsStackHeight, setControlsStackHeight] = useState(0);
  const controlsStackRoRef = useRef<ResizeObserver | null>(null);
  const attachControlsStack = useCallback((el: HTMLDivElement | null) => {
    controlsStackRoRef.current?.disconnect();
    controlsStackRoRef.current = null;
    if (!el) return;
    const measure = () => setControlsStackHeight(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    controlsStackRoRef.current = ro;
  }, []);
  const { text: descriptionText, loading: descriptionLoading, viewCount: descriptionViews, uploadDate: descriptionDate } = useVideoDescription(playingFile?.path);
  const [miniNavMode, setMiniNavMode] = useState<string>(
    () => localStorage.getItem("ruforge-nav-mode") ?? "default",
  );
  useEffect(() => {
    syncRuforgeVideoPalette(miniNavMode !== "music" && settings.legacyVideoColors === true);
  }, [miniNavMode, settings.legacyVideoColors]);
  const [library, setLibrary] = useState<GalleryEntry[]>([]);
  const libraryPosterBackfillEpochRef = useRef(0);
  const [isGalleryHovered, setIsGalleryHovered] = useState(false);
  const [, setIsFocused] = useState(true);
  const [loopMode, setLoopMode] = useState<LoopMode>(() => readInitialPlayerLoopModeFromLs());
  const [isShuffling, setIsShuffling] = useState(false);
  const [isMediaSelectorOpen, setIsMediaSelectorOpen] = useState(false);

  const [volumeLabel, setVolumeLabel] = useState(() => {
    const saved = localStorage.getItem("miniplayer-volume");
    return saved ? Math.round(parseFloat(saved) * 100) : 100;
  });
  const [isMuted, setIsMuted] = useState(false);
  const { feedback: centerFeedback, showFeedback: showCenterFeedback } =
    usePlayerCenterFeedback();
  const { flash: skipFlash, showSkip } = useSkipFlash();
  const mediaRef = useRef<HTMLMediaElement>(null);
  useVolumeLeveler(mediaRef);
  /** Tracks which file path the mounted media element belongs to (after layout). */
  const mediaPathRef = useRef<string | null>(null);
  /** When set, next `loadedmetadata` on the main media element uses this instead of `readResumeSeconds`. */
  const playInMiniStartTimeRef = useRef<number | null>(null);
  const handoffPausedRef = useRef(false);
  /** Avoid re-seeking on repeat `loadedmetadata` while the same file keeps playing. */
  const resumeSeekAppliedPathRef = useRef<string | null>(null);
  const ambientCanvasRef = useRef<HTMLCanvasElement>(null);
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
  const [isPressing, setIsPressing] = useState<"left" | "right" | null>(null);
  const [previousSpeed, setPreviousSpeed] = useState(1);
  const videoPressTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const blockClickRef = useRef(false);
  const videoSurfaceRef = useRef<HTMLDivElement>(null);
  const freezeZoom = useFreezeFrameZoom({
    viewportRef: videoSurfaceRef,
    mediaRef,
    enabled: isLargeMode && !playingAudioOnly && isPaused,
  });
  const [mediaBlendOpacity, setMediaBlendOpacity] = useState(1);
  const prevVideoPathRef = useRef<string | null>(null);

  const [subtitleTracks, setSubtitleTracks] = useState<SubtitleTrack[]>([]);
  const subtitleBlobTracksRef = useRef<SubtitleTrack[]>([]);
  const [selectedSubtitleLang, setSelectedSubtitleLang] = useState("");
  const [isSubtitlesEnabled, setIsSubtitlesEnabled] = useState(false);
  const [showSubtitleMenu, setShowSubtitleMenu] = useState(false);
  const subtitleOverlayTextRef = useRef<HTMLDivElement>(null);
  const subtitleDragRowRef = useRef<HTMLDivElement>(null);
  /** Top of expanded-mode scrub strip — captions avoid overlapping higher-z controls. */
  const subtitleLayoutLimitRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const win = getCurrentWindow();
    win.setAlwaysOnTop(ghostMode || isPinned).catch(console.error);
  }, [isPinned, ghostMode]);

  useEffect(() => {
    getCurrentWindow().setIgnoreCursorEvents(ghostMode).catch(console.error);
    if (!ghostMode) return;
    // Mouse events stop arriving, so hover state from the click that turned ghost on would stick.
    setIsHovering(false);
    setIsGalleryHovered(false);
    setIsMediaSelectorOpen(false);
    setShowSubtitleMenu(false);
  }, [ghostMode]);

  useEffect(() => {
    const win = getCurrentWindow();
    let cancelled = false;
    const librarySize = new LogicalSize(
      VIDEO_LIBRARY_MAX_WIDTH,
      VIDEO_LIBRARY_MAX_HEIGHT,
    );

    const releasePlaybackWindowChrome = async () => {
      await win.setResizable(true);
      await win.setMinSize(null);
      await win.setMaxSize(null);
    };

    const applyLibraryWindowChrome = async () => {
      setIsMediaSelectorOpen(false);
      await win.setResizable(false);
      await win.setMinSize(librarySize);
      await win.setMaxSize(librarySize);
      await win.setSize(librarySize);
    };

    const enforceLibraryWindowSize = async () => {
      if (cancelled) return;
      const physical = await win.innerSize();
      const scale = await win.scaleFactor();
      const logical = physical.toLogical(scale);
      if (
        Math.abs(logical.width - VIDEO_LIBRARY_MAX_WIDTH) > 2 ||
        Math.abs(logical.height - VIDEO_LIBRARY_MAX_HEIGHT) > 2
      ) {
        await win.setSize(librarySize);
      }
    };

    if (playingFile) {
      void releasePlaybackWindowChrome().catch(console.error);
      return () => {
        cancelled = true;
      };
    }

    void applyLibraryWindowChrome()
      .then(() => enforceLibraryWindowSize())
      .catch(console.error);

    const unlistenResize = win.onResized(() => {
      void enforceLibraryWindowSize().catch(console.error);
    });

    return () => {
      cancelled = true;
      void unlistenResize.then((unlisten) => unlisten());
    };
  }, [playingFile]);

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

  useEffect(() => {
    setShowSubtitleMenu(false);
    const audioOnly = Boolean(playingFile && isAudioOnlyPath(playingFile.path));
    if (!playingFile || audioOnly) {
      revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
      subtitleBlobTracksRef.current = [];
      setSubtitleTracks([]);
      setIsSubtitlesEnabled(false);
      setSelectedSubtitleLang("");
      return;
    }
    revokeSubtitleBlobSrcs(subtitleBlobTracksRef.current);
    subtitleBlobTracksRef.current = [];
    let cancelled = false;
    fetchSubtitleTracks(playingFile.path)
      .then((raw) => subtitleTracksWithBlobSrc(raw))
      .then((tracks) => {
        if (cancelled) {
          revokeSubtitleBlobSrcs(tracks);
          return;
        }
        subtitleBlobTracksRef.current = tracks;
        setSubtitleTracks(tracks);
        const pref = readSubtitlePreferredLang()?.trim() || null;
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
  }, [playingFile?.path]);

  useEffect(() => {
    const audioOnly = Boolean(playingFile && isAudioOnlyPath(playingFile.path));
    if (!playingFile || audioOnly) return;
    const v = mediaRef.current as HTMLVideoElement | null;
    if (!v || v.tagName !== "VIDEO") return;
    const apply = () => syncVideoTextTrackModes(v, isSubtitlesEnabled, selectedSubtitleLang);
    apply();
    const id = requestAnimationFrame(apply);
    return () => cancelAnimationFrame(id);
  }, [playingFile?.path, isSubtitlesEnabled, selectedSubtitleLang, subtitleTracks, isSmallMode]);

  useSubtitleCueOverlay({
    videoRef: mediaRef as React.RefObject<HTMLVideoElement | null>,
    textElRef: subtitleOverlayTextRef,
    dragRowRef: subtitleDragRowRef,
    layoutLimitRef: subtitleLayoutLimitRef,
    layoutContainerRef: videoSurfaceRef,
    inactive: isSmallMode || !playingFile || Boolean(playingFile && isAudioOnlyPath(playingFile.path)),
    captionsEnabled: isSubtitlesEnabled,
    selectedLang: selectedSubtitleLang,
    filePath: playingFile?.path ?? "",
    subtitleTracks,
  });

  useEffect(() => {
    const run = async () => {
      const posterEpoch = ++libraryPosterBackfillEpochRef.current;
      try {
        const snapshot = await invoke<LibrarySnapshot>("get_library_snapshot");
        const data = snapshot.entries;
        if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
        setLibrary(data);

        const mediaFiles = data.flatMap((e) => (e.kind === "media" ? [e] : e.items));
        const missing = filesMissingPoster(mediaFiles);
        if (missing.length === 0) return;

        void (async () => {
          await ensurePostersForFiles(missing);
          if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
          try {
            const refreshed = await invoke<LibrarySnapshot>("get_library_snapshot");
            if (libraryPosterBackfillEpochRef.current !== posterEpoch) return;
            setLibrary(refreshed.entries);
          } catch (e) {
            console.error(e);
          }
        })();
      } catch (e) {
        console.error(e);
      }
    };
    void run();
    const unlisten = listen("library-changed", () => {
      void run();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  const videoLibraryEntries = useMemo(
    () => filterMainLibraryEntries(library, settings.hideAudioFromMainLibrary !== false),
    [library, settings.hideAudioFromMainLibrary],
  );

  const stripEntries = useMemo(
    () =>
      [...videoLibraryEntries].sort((a, b) => {
        const timeA = a.kind === "media" ? a.created : (a.items[0]?.created || 0);
        const timeB = b.kind === "media" ? b.created : (b.items[0]?.created || 0);
        return timeB - timeA;
      }),
    [videoLibraryEntries],
  );

  const groupEntriesByDate = (entries: GalleryEntry[]) => {
    const sorted = [...entries].sort((a, b) => {
      const timeA = a.kind === 'media' ? a.created : (a.items[0]?.created || 0);
      const timeB = b.kind === 'media' ? b.created : (b.items[0]?.created || 0);
      return timeB - timeA;
    });

    const groups: { [key: string]: GalleryEntry[] } = {};

    sorted.forEach(entry => {
      const timestamp = entry.kind === 'media' ? entry.created : (entry.items[0]?.created || 0);
      const date = new Date(timestamp * 1000);
      const today = new Date();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);

      let dateLabel = "";
      if (date.toDateString() === today.toDateString()) {
        dateLabel = "Today";
      } else if (date.toDateString() === yesterday.toDateString()) {
        dateLabel = "Yesterday";
      } else {
        dateLabel = date.toLocaleDateString(undefined, { 
          weekday: 'long', 
          month: 'long', 
          day: 'numeric',
          year: date.getFullYear() !== today.getFullYear() ? 'numeric' : undefined
        });
      }

      if (!groups[dateLabel]) groups[dateLabel] = [];
      groups[dateLabel].push(entry);
    });

    return groups;
  };

  useEffect(() => {
    const win = getCurrentWindow();
    
    const onBlur = () => {
      setIsFocused(false);
      setMiniWindowFocused(false);
    };
    const onFocus = () => {
      setIsFocused(true);
      setMiniWindowFocused(true);
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);

    const unlistenFocus = win.onFocusChanged(({ payload: focused }) => {
      setIsFocused(focused);
      setMiniWindowFocused(focused);
    });
    void win.isFocused().then((f) => setMiniWindowFocused(f));

    return () => { 
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      unlistenFocus.then(f => f()); 
    };
  }, []);

  const handleMouseEnter = () => {
    setIsHovering(true);
    // Raise z-order without calling SetForegroundWindow, which sends a synthetic
    // WM_MOUSELEAVE in WebView2 that clears isHovering and hides controls.
    getCurrentWindow().setAlwaysOnTop(true).catch(console.error);
  };

  const handleMouseLeave = () => {
    setIsHovering(false);
    // Restore to the user's explicit pin preference when the mouse exits.
    getCurrentWindow().setAlwaysOnTop(ghostModeRef.current || isPinned).catch(console.error);
  };

  const applyMiniHandoff = (payload: PlayInMiniPayload) => {
    const startTime = Number.isFinite(payload.startTime) ? Math.max(0, payload.startTime) : 0;
    const paused = payload.paused ?? false;
    handoffPausedRef.current = paused;
    playInMiniStartTimeRef.current = startTime;

    if (typeof payload.playbackSpeed === "number" && payload.playbackSpeed > 0) {
      setPlaybackSpeed(payload.playbackSpeed);
    }
    if (typeof payload.volume === "number") {
      const vol = Math.max(0, Math.min(1, payload.volume));
      setVolumeLabel(Math.round(vol * 100));
      localStorage.setItem("miniplayer-volume", String(vol));
    }
    if (typeof payload.muted === "boolean") setIsMuted(payload.muted);

    if (mediaPathRef.current !== payload.file.path) {
      setIsPaused(paused);
      return;
    }

    const v = mediaRef.current;
    if (!v) return;
    let t = startTime;
    const durReady = isFinite(v.duration) && v.duration > 0;
    if (durReady) t = Math.min(t, v.duration);
    v.currentTime = t;
    v.playbackRate = payload.playbackSpeed ?? playbackSpeed;
    applyMediaOutputState(
      v,
      (typeof payload.volume === "number" ? payload.volume : volumeLabel / 100) *
        endFadeGainRef.current,
      payload.muted ?? isMuted,
    );
    if (paused) {
      v.pause();
      setIsPaused(true);
    } else {
      void v.play().catch(() => {});
      setIsPaused(false);
    }
    if (durReady) {
      playInMiniStartTimeRef.current = null;
      resumeSeekAppliedPathRef.current = payload.file.path;
      setCurrentTime(t);
      setDuration(v.duration);
      setProgress((t / v.duration) * 100);
    }
  };

  useEffect(() => {
    if (!playingFile) {
      setLoopMode(readInitialPlayerLoopModeFromLs());
      return;
    }
    const session = readInitialPlayerLoopModeFromLs();
    const next = resolveLoopModeForPlay(readLoopModeForPath(playingFile.path), session);
    if (next === "off" || next === "all") writePlayerLoopModeToLs(next);
    setLoopMode(next);
  }, [playingFile?.path]);

  useEffect(() => {
    if (mediaRef.current) mediaRef.current.loop = loopMode === "one";
  }, [loopMode, playingFile?.path]);

  useVideoAmbientBackdrop(
    mediaRef as React.RefObject<HTMLVideoElement | null>,
    ambientCanvasRef,
    Boolean(playingFile && !playingAudioOnly && !isSmallMode),
  );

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

  const applyPlayInMiniHandoff = useCallback((payload: PlayInMiniPayload) => {
    const startTime = Number.isFinite(payload.startTime)
      ? Math.max(0, payload.startTime)
      : 0;
    playInMiniStartTimeRef.current = startTime;
    handoffPausedRef.current = payload.paused ?? false;
    setCurrentTime(startTime);
    setDuration(0);
    setProgress(0);
    setBuffered(0);
    setPlayingFile(payload.file);
    if (payload.navMode) setMiniNavMode(payload.navMode);
    const session = readInitialPlayerLoopModeFromLs();
    const nextLoop = resolveLoopModeForPlay(readLoopModeForPath(payload.file.path), session);
    if (nextLoop !== session) writePlayerLoopModeToLs(nextLoop);
    setLoopMode(nextLoop);
    incrementViewCount(payload.file);
    void emit("stop-playback", "mini-player");
    getCurrentWindow().setFocus().catch(console.error);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => applyMiniHandoff(payload));
    });
  }, []);

  useLayoutEffect(() => registerVideoMiniHandoffSink(applyPlayInMiniHandoff), [
    applyPlayInMiniHandoff,
  ]);

  useLayoutEffect(() => {
    let disposed = false;
    const cleanups: Array<() => void> = [];

    void listen<string>("stop-playback", (event) => {
      if (event.payload !== "mini-player") {
        const v = mediaRef.current;
        if (v) v.pause();
        setPlayingFile(null);
        setIsPaused(true);
      }
    }).then((fn) => {
      if (disposed) {
        fn();
        return;
      }
      cleanups.push(fn);
    });

    return () => {
      disposed = true;
      for (const fn of cleanups) fn();
    };
    // applyMiniHandoff closes over latest volume/speed handlers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const adjustVolume = (delta: number) => {
    const start = volumeLabel / 100;
    const target = Math.max(0, Math.min(1, start + delta));
    if (Math.abs(target - start) < 0.001) return;

    setVolumeLabel(Math.round(target * 100));
    localStorage.setItem("miniplayer-volume", target.toString());
    if (mediaRef.current) {
      applyMediaOutputState(
        mediaRef.current,
        target * endFadeGainRef.current,
        isMuted,
      );
    }
    showCenterFeedback({
      kind: "volume",
      level: target,
      muted: target <= 0,
    });
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (!mediaRef.current || e.ctrlKey) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.deltaY === 0) return;
    
    // Request window focus on interaction. The onFocusChanged listener will handle the opacity.
    getCurrentWindow().setFocus();

    // Unmute on scroll if muted
    if (mediaRef.current.muted) {
      mediaRef.current.muted = false;
      setIsMuted(false);
    }

    const delta = e.deltaY > 0 ? -0.05 : 0.05;
    adjustVolume(delta);
  };

  /** Last natural-playback time; cleared on every seek so a jump never reads as playing through a chapter end. */
  const ghostPrevTimeRef = useRef<number | null>(null);
  const ghostChapterPauseRef = useRef<{
    enabled: boolean;
    chapters: NormalizedChapter[] | null;
    seek: (t: number) => void;
  }>({ enabled: false, chapters: null, seek: () => {} });
  const [chapterDone, setChapterDone] = useState<{ next: number; total: number; nonce: number } | null>(null);

  const checkGhostChapterPause = (v: HTMLMediaElement, t: number) => {
    const prev = ghostPrevTimeRef.current;
    ghostPrevTimeRef.current = t;
    const { enabled, chapters: chs, seek } = ghostChapterPauseRef.current;
    if (!enabled || !chs || v.paused) return;
    // timeupdate fires about 4x a second; anything well past that is a seek, not playback.
    const done = crossedChapterEnd(chs, prev, t, 1.5 * Math.max(1, v.playbackRate));
    if (done === null) return;
    v.pause();
    seek(chs[done + 1]!.start_time);
    setChapterDone((d) => ({ next: done + 1, total: chs.length, nonce: (d?.nonce ?? 0) + 1 }));
  };

  useEffect(() => {
    if (playingFile && !isAudioOnlyPath(playingFile.path)) {
      syncVideoWatchSession(playingFile, "mini", "switched");
    }
  }, [playingFile?.path]);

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

  const chapters = useMemo(() => {
    if (!playingFile) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : playingFile.duration > 0
          ? playingFile.duration
          : 0;
    return (
      normalizeChapters(playingFile.chapters, dur) ??
      normalizeChapters(chaptersFromDescription(descriptionText, dur), dur)
    );
  }, [playingFile?.chapters, playingFile?.duration, duration, descriptionText]);

  const [scrubberBarWidthPx, setScrubberBarWidthPx] = useState(0);
  // The scrub strip unmounts whenever the controls hide: measure each element it mounts as, and drop hover
  // state on unmount since no mouseleave fires for a removed element.
  const [scrubStripEl, setScrubStripEl] = useState<HTMLDivElement | null>(null);
  const attachScrubStrip = useCallback(
    (el: HTMLDivElement | null) => {
      subtitleLayoutLimitRef.current = el;
      setScrubStripEl(el);
      if (!el) onScrubberMouseLeave();
    },
    [onScrubberMouseLeave],
  );
  useEffect(() => {
    if (!scrubStripEl) return;
    const sync = () => setScrubberBarWidthPx(scrubStripEl.getBoundingClientRect().width);
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(scrubStripEl);
    return () => ro.disconnect();
  }, [scrubStripEl]);

  const spriteHover = useMemo(() => {
    if (!isScrubHovering) return null;
    const dur =
      isFinite(duration) && duration > 0
        ? duration
        : playingFile && playingFile.duration > 0
          ? playingFile.duration
          : 0;
    if (!isFinite(dur) || dur <= 0) return null;
    const hoverTimeSec =
      chapters && chapters.length >= 2 && scrubberBarWidthPx > 0
        ? timeForScrubberPercent(chapters, dur, scrubHoverPercent, scrubberBarWidthPx)
        : (scrubHoverPercent / 100) * dur;
    return { hoverTimeSec, isActive: true as const };
  }, [
    isScrubHovering,
    scrubHoverPercent,
    duration,
    playingFile?.duration,
    chapters,
    scrubberBarWidthPx,
  ]);

  const scrubberThumbs = useScrubberThumbs(playingFile?.path, {
    audioOnly: playingFile ? isAudioOnlyPath(playingFile.path) : true,
    allowGenerate: false,
    initialPaths: playingFile?.scrubSpritePaths,
    scrubSpritesComplete: playingFile?.scrubSpritesComplete,
    spriteHover,
  });

  const resolveScrubTime = useCallback(
    (clientX: number, bar: HTMLElement): number => {
      const rect = bar.getBoundingClientRect();
      const v = mediaRef.current;
      if (rect.width <= 0 || !v || !isFinite(v.duration)) return 0;
      const dur = duration > 0 ? duration : v.duration;
      return timeForScrubberClientX(
        chapters,
        dur,
        clientX,
        rect.left,
        rect.width,
      );
    },
    [chapters, duration],
  );

  const applySeekTime = useCallback(
    (t: number, opts?: { persist?: boolean }) => {
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      applySeekRatio(t / v.duration, opts);
    },
    [applySeekRatio],
  );

  const seekRatioFromClientX = (clientX: number, bar: HTMLElement) => {
    const rect = bar.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
  };

  const handleScrubberBarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !mediaRef.current) return;
    e.preventDefault();
    const bar = e.currentTarget;
    const v = mediaRef.current;
    if (!isFinite(v.duration)) return;

    wasPlayingBeforeScrubRef.current = !v.paused;
    if (wasPlayingBeforeScrubRef.current) v.pause();

    const r0 = seekRatioFromClientX(e.clientX, bar);
    setHoverPercentDirect(r0 * 100);
    applySeekTime(resolveScrubTime(e.clientX, bar));

    const onMove = (ev: MouseEvent) => {
      const r = seekRatioFromClientX(ev.clientX, bar);
      setHoverPercentDirect(r * 100);
      applySeekTime(resolveScrubTime(ev.clientX, bar));
    };

    const onUp = (ev: MouseEvent) => {
      applySeekTime(resolveScrubTime(ev.clientX, bar), { persist: true });
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);

      if (wasPlayingBeforeScrubRef.current && mediaRef.current) {
        const media = mediaRef.current;
        const startPlay = () => {
          void media.play().catch(() => {});
        };
        if (media.seeking) {
          media.addEventListener("seeked", startPlay, { once: true });
        } else {
          requestAnimationFrame(() => {
            if (media.seeking) {
              media.addEventListener("seeked", startPlay, { once: true });
            } else {
              startPlay();
            }
          });
        }
      }
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  const handleMouseMoveScrubber = onScrubberMouseMove;

  const handleScrubberMouseLeave = () => {
    onScrubberMouseLeave();
  };

  const scrubBarProgressPct = scrubPreviewRatio !== null ? scrubPreviewRatio * 100 : progress;

  const activeChapter = useMemo(
    () => (chapters ? chapterAtTime(chapters, currentTime) : null),
    [chapters, currentTime],
  );

  const miniSbScrubBar = Boolean(playingFile) && (isLargeMode || isSmallMode);

  const seekToTimeSeconds = useCallback(
    (t: number) => {
      const v = mediaRef.current;
      if (!v || !isFinite(v.duration) || v.duration <= 0) return;
      applySeekRatio(t / v.duration, { persist: true });
    },
    [applySeekRatio],
  );

  const bumpSbStat = useCallback(
    (cat: SponsorBlockSkipCategory, field: "appearances" | "manualSkips" | "undoSignals") => {
      setSettings((prev) => {
        const fresh = loadMergedSettings();
        const baseStats = fresh.sponsorBlockCategoryStats;
        const cur = baseStats[cat] ?? {
          appearances: 0,
          manualSkips: 0,
          undoSignals: 0,
        };
        const stats = {
          ...baseStats,
          [cat]: { ...cur, [field]: cur[field] + 1 },
        };
        const next = { ...prev, ...fresh, sponsorBlockCategoryStats: stats };
        try {
          localStorage.setItem(
            "ruforge-settings",
            JSON.stringify({ ...fresh, sponsorBlockCategoryStats: stats }),
          );
        } catch {
          /* ignore */
        }
        return next;
      });
    },
    [],
  );

  const onSbAppearance = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "appearances");
    },
    [bumpSbStat],
  );

  const onSbManualSkip = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "manualSkips");
    },
    [bumpSbStat],
  );

  const onSbDemoteUndo = useCallback(
    (cat: SponsorBlockSkipCategory) => {
      bumpSbStat(cat, "undoSignals");
    },
    [bumpSbStat],
  );

  const getSbMediaElement = useCallback(() => mediaRef.current, []);

  const sponsorBlock = useSponsorBlockPlayback({
    file: playingFile ?? SPONSORBLOCK_STUB_FILE,
    currentTime,
    enabled:
      settings.sponsorBlockEnabled &&
      miniSbScrubBar &&
      Boolean(playingFile?.sourceId?.trim()),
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
      : playingFile && playingFile.duration > 0
        ? playingFile.duration
        : 0;

  const sbOverlayActive =
    settings.sponsorBlockEnabled && miniSbScrubBar && scrubDuration > 0;

  useEffect(() => {
    if (!isPaused) {
      setIsGalleryHovered(false);
    }
  }, [isPaused]);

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

  const changeVolume = useCallback(
    (v: number) => {
      const clamped = Math.min(1, Math.max(0, v));
      const pct = Math.round(clamped * 100);
      const nextMuted = clamped > 0 ? false : isMuted;
      setVolumeLabel(pct);
      localStorage.setItem("miniplayer-volume", String(clamped));
      if (clamped > 0 && isMuted) setIsMuted(false);
      const el = mediaRef.current;
      if (el) {
        applyMediaOutputState(el, clamped * endFadeGainRef.current, nextMuted);
      }
      showCenterFeedback({
        kind: "volume",
        level: clamped,
        muted: nextMuted,
      });
    },
    [isMuted, showCenterFeedback],
  );

  const toggleSubtitles = useCallback(() => {
    if (subtitleTracks.length === 0) {
      showCenterFeedback({ kind: "cc-unavailable" });
      return;
    }
    if (isSubtitlesEnabled) {
      setIsSubtitlesEnabled(false);
      showCenterFeedback({ kind: "cc", enabled: false });
      return;
    }
    const track =
      subtitleTracks.find((t) => t.lang === selectedSubtitleLang) ?? subtitleTracks[0];
    if (!track) return;
    setSelectedSubtitleLang(track.lang);
    setIsSubtitlesEnabled(true);
    showCenterFeedback({ kind: "cc", enabled: true });
  }, [subtitleTracks, isSubtitlesEnabled, selectedSubtitleLang, showCenterFeedback]);

  const seekToPercent = useCallback(
    (fraction: number) => {
      if (scrubDuration <= 0) return;
      seekToTimeSeconds(Math.min(scrubDuration, Math.max(0, scrubDuration * fraction)));
    },
    [scrubDuration, seekToTimeSeconds],
  );

  const showGallery = isMediaSelectorOpen;

  const isProbablyWindows = isWindowsPlatform();

  const openWindowsSoundSettings = () => {
    invoke("open_windows_sound_settings").catch(console.error);
  };

  const audioPlaylistMini = useMemo(
    () =>
      library
        .flatMap(e => e.kind === 'media' ? [e] : e.items)
        .filter((f) => isAudioOnlyPath(f.path))
        .sort((a, b) =>
          a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }),
        ),
    [library],
  );

  const playlistIdxMini =
    playingFile && playingAudioOnly
      ? audioPlaylistMini.findIndex((p) => p.path === playingFile.path)
      : -1;
  const nextMini =
    playingFile && playlistIdxMini >= 0 && playlistIdxMini < audioPlaylistMini.length - 1
      ? audioPlaylistMini[playlistIdxMini + 1]
      : null;
  const prefetchMini = Boolean(playingAudioOnly && readAudioPrefetchNext() && nextMini);

  const videoPlaylistMini = useMemo(
    () =>
      library
        .flatMap((e) => (e.kind === "media" ? [e] : e.items))
        .filter((f) => !isAudioOnlyPath(f.path))
        .sort((a, b) =>
          a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: "base" }),
        ),
    [library],
  );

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

  const applyVideoOutputWithFade = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    applyMediaOutputState(el, (volumeLabel / 100) * endFadeGainRef.current, isMuted);
  }, [volumeLabel, isMuted]);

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

  const wrapFolderNext = useCallback((): MediaFile | null => {
    const playlist = playingAudioOnly ? audioPlaylistMini : videoPlaylistMini;
    if (!playingFile || playlist.length < 2) return null;
    const idx = playlist.findIndex((p) => p.path === playingFile.path);
    if (idx < 0) return null;
    return playlist[(idx + 1) % playlist.length] ?? null;
  }, [playingFile, playingAudioOnly, audioPlaylistMini, videoPlaylistMini]);

  const cycleLoop = useCallback(() => {
    setLoopMode((prev) => {
      const next = cycleLoopMode(prev);
      if (playingFile) writeLoopModeForPath(playingFile.path, next);
      if (next !== "one") writePlayerLoopModeToLs(next);
      if (mediaRef.current) mediaRef.current.loop = next === "one";
      return next;
    });
  }, [playingFile]);

  const [ghostHudStep, setGhostHudStep] = useState(0);

  const jumpPrevChapter = useCallback(() => {
    if (!chapters) return;
    const prev = prevChapterIndex(chapters, activeChapter?.index ?? 0);
    seekToTimeSeconds(prev !== null ? chapters[prev]!.start_time : 0);
    setGhostHudStep((n) => n + 1);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const jumpNextChapter = useCallback(() => {
    if (!chapters) return;
    const next = nextChapterIndex(chapters, activeChapter?.index ?? 0);
    if (next !== null) seekToTimeSeconds(chapters[next]!.start_time);
    setGhostHudStep((n) => n + 1);
  }, [chapters, activeChapter?.index, seekToTimeSeconds]);

  const playerHotkeyHandlers: PlayerKeyboardShortcutHandlers = {
    enabled: Boolean(playingFile),
    volume: volumeLabel / 100,
    playbackSpeed,
    hasChapters: chapters != null && chapters.length > 0,
    togglePlay,
    skip: seek,
    changeVolume,
    toggleMute: () => {
      setIsMuted((m) => {
        const next = !m;
        const el = mediaRef.current;
        if (el) {
          applyMediaOutputState(el, (volumeLabel / 100) * endFadeGainRef.current, next);
        }
        showCenterFeedback({
          kind: "volume",
          level: volumeLabel / 100,
          muted: next,
        });
        return next;
      });
    },
    setMuted: setIsMuted,
    cycleLoopMode: cycleLoop,
    toggleSubtitles,
    setPlaybackSpeed,
    seekToPercent: scrubDuration > 0 ? seekToPercent : undefined,
    jumpPrevChapter: chapters ? jumpPrevChapter : undefined,
    jumpNextChapter: chapters ? jumpNextChapter : undefined,
  };
  usePlayerKeyboardShortcuts(playerHotkeyHandlers);
  const playerHotkeyHandlersRef = useRef(playerHotkeyHandlers);
  playerHotkeyHandlersRef.current = playerHotkeyHandlers;

  const canGhost = isLargeMode && Boolean(playingFile);
  const canGhostRef = useRef(canGhost);
  canGhostRef.current = canGhost;

  useEffect(() => {
    if (!canGhost) setGhostMode(false);
  }, [canGhost]);

  const { ghostOpacity, noteManualToggle } = useMiniAutoGhost({
    settings,
    canGhost,
    ghostMode,
    setGhostMode,
  });

  useMiniArrange({
    ghostModeRef,
    setGhostMode,
    ghostOpacity,
  });

  useEffect(() => {
    const unlisten = listenPrivateQueue<DesktopIslandControl>(
      "playback-surface-control",
      "playback-surface-control",
      (control) => {
        if (!control || typeof control !== "object") return;
        const handlers = playerHotkeyHandlersRef.current;
        if (control.type === "togglePlay") {
          runPlayerHotkeyAction("player.playPause", handlers);
          return;
        }
        if (control.type === "skipNext") {
          runPlayerHotkeyAction("player.nextChapter", handlers);
          return;
        }
        if (control.type === "skipBy" && typeof control.delta === "number") {
          handlers.skip(control.delta);
        }
      },
    );
    return () => void unlisten.then((u) => u());
  }, []);

  ghostChapterPauseRef.current = {
    enabled: ghostMode && settings.ghostPauseAtChapterEnd && loopMode !== "one" && !playingAudioOnly,
    chapters,
    seek: seekToTimeSeconds,
  };

  const ghostHudIndex = activeChapter?.index ?? -1;
  useEffect(() => {
    setChapterDone((d) => (d && d.next === ghostHudIndex ? d : null));
  }, [ghostHudIndex]);
  useEffect(() => {
    setChapterDone(null);
  }, [loopMode, ghostOpacity, ghostHudStep, ghostMode]);

  const notify = useRuforgeStore((s) => s.notify);
  const reportTakenChords = useCallback(
    (chords: string[]) => {
      const names = chords.map(formatChord).join(", ");
      notify(`Another app already uses ${names}, so RuForge can't listen for it system-wide.`, "warning");
    },
    [notify],
  );

  const ghostToggleChords = resolveBindings("player.ghostMode", settings.hotkeyBindings);
  const ghostToggleLabel = ghostToggleChords[0] ? formatChord(ghostToggleChords[0]) : null;
  const ghostToggleShortcuts: SystemShortcut[] = ghostToggleChords.map((chord) => ({
    chord,
    run: () => {
      if (!canGhostRef.current) return;
      noteManualToggle();
      setGhostMode((on) => !on);
    },
  }));
  useSystemShortcuts(canGhost, ghostToggleShortcuts, reportTakenChords);

  const ghostPlaybackShortcuts: SystemShortcut[] = GHOST_PLAYBACK_ACTIONS.flatMap(({ id, runs }) =>
    resolveBindings(id, settings.hotkeyBindings).map((chord) => ({
      chord,
      run: () => {
        if (!ghostModeRef.current || !canGhostRef.current) return;
        runPlayerHotkeyAction(runs, playerHotkeyHandlersRef.current);
      },
    })),
  );
  useSystemShortcuts(ghostMode, ghostPlaybackShortcuts, reportTakenChords);

  const incrementViewCount = (file: MediaFile) => {
    const saved = localStorage.getItem(`views-${file.path}`);
    const current = saved ? parseInt(saved) : 0;
    localStorage.setItem(`views-${file.path}`, (current + 1).toString());
  };

  const handleSelectMedia = (file: MediaFile) => {
    setEndScreen(null);
    setEndDimOpacity(0);
    setEndCardHovered(false);
    endFadeGainRef.current = 1;
    endSuggestionsForPathRef.current = null;
    setPlayingFile(file);
    incrementViewCount(file);
    setIsMediaSelectorOpen(false);
    emitActivityHandoffSync("video-mini", file, 0, false);
    void emit("stop-playback", "mini-player");
  };

  const sendBackToMain = async () => {
    if (!playingFile) return;
    const media = mediaRef.current;
    const payload: SendToMainPayload = {
      file: playingFile,
      currentTime: media?.currentTime ?? 0,
      paused: media ? media.paused : true,
      playbackSpeed,
      volume: volumeLabel / 100,
      muted: isMuted,
    };
    if (media) {
      writePlaybackPos(playingFile.path, media.currentTime, media.duration);
    }
    const { emit } = await import("@tauri-apps/api/event");
    await emit("send-to-main", payload);
    const main = await WebviewWindow.getByLabel("main");
    await main?.setFocus().catch(console.error);
    await closeVideoMiniFromMini();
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

  const resolveNextTrack = (): MediaFile | null => {
    if (isShuffling) return pickShuffleNext();
    return playingAudioOnly ? nextMini : nextVideoMini;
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

  const handleEndScreenSelect = (next: MediaFile) => {
    handleSelectMedia(next);
  };

  const handleEndScreenCancelTimer = () => {
    setEndScreen((prev) => (prev ? { ...prev, autoplayArmed: false } : null));
  };

  const handleEndScreenPlayNow = () => {
    const primary = endScreen?.suggestions[0];
    if (!primary) return;
    handleEndScreenSelect(primary);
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
  }, [playingFile?.path]);

  useEffect(() => {
    if (loopMode !== "off") {
      setEndScreen(null);
      setEndDimOpacity(0);
      setEndCardHovered(false);
      endFadeGainRef.current = 1;
    }
  }, [loopMode]);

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
  ]);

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

  useEffect(() => {
    if (!playingFile || isAudioOnlyPath(playingFile.path)) {
      prevVideoPathRef.current = playingFile?.path ?? null;
      setMediaBlendOpacity(1);
      return;
    }
    const p = playingFile.path;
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
  }, [playingFile]);

  const handleMiniVideoMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || isSmallMode) return;
    const rect = videoSurfaceRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const x = e.clientX - rect.left;
    const side = x > rect.width / 2 ? "right" : "left";
    videoPressTimeoutRef.current = setTimeout(() => {
      setIsPressing(side);
      setPreviousSpeed(playbackSpeed);
      setPlaybackSpeed(side === "right" ? 2 : 0.5);
    }, 500);
  };

  const handleMiniVideoMouseUpLeave = () => {
    if (videoPressTimeoutRef.current) {
      clearTimeout(videoPressTimeoutRef.current);
      videoPressTimeoutRef.current = null;
    }
    if (isPressing) {
      setPlaybackSpeed(previousSpeed);
      setIsPressing(null);
      blockClickRef.current = true;
      window.setTimeout(() => {
        blockClickRef.current = false;
      }, 50);
    }
  };

  const controlsVisible =
    !ghostMode && !isSmallMode && ((isCursorVisible && isHovering) || isPaused || isGalleryHovered);

  // Ghost paints only the video frame, so the badge pins to that frame's corner, not the window's.
  const ghostFrameInset = (() => {
    if (!videoDims || playingAudioOnly) return { top: 0, right: 0 };
    const scale = Math.min(winSize.width / videoDims.w, winSize.height / videoDims.h);
    return {
      top: Math.max(0, (winSize.height - videoDims.h * scale) / 2),
      right: Math.max(0, (winSize.width - videoDims.w * scale) / 2),
    };
  })();

  const showGhostHud = ghostMode && Boolean(playingFile) && !playingAudioOnly;
  const ghostReadoutText = chapterDone
    ? ghostChapterDoneReadout(chapterDone.next, chapterDone.total)
    : ghostChapterReadout(chapters, ghostHudIndex, loopMode !== "off");
  const ghostEdgeDuration = duration > 0 ? duration : (playingFile?.duration ?? 0);

  return (
    <div 
      className={`h-screen w-screen overflow-hidden select-none relative group/mini outline-none ring-0 transition-opacity duration-200 ${ghostMode ? '' : 'bg-[#121212] rounded-3xl shadow-2xl [clip-path:inset(0_round_1.5rem)]'} ${!isCursorVisible && !isPaused ? 'cursor-none' : ''} ${!controlsVisible ? 'controls-hidden' : ''}`}
      style={ghostMode ? { opacity: ghostOpacity } : undefined}
      data-music-mode={miniNavMode === "music" ? "true" : undefined}
      data-ghost={ghostMode ? "true" : undefined}
      onWheel={handleWheel}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >

      {ghostMode ? (
        <div
          className="pointer-events-none absolute z-[160] flex items-center gap-1.5 rounded-full bg-black/60 py-1 pl-2 pr-2.5 text-white/85 backdrop-blur-md"
          style={{ top: ghostFrameInset.top + 8, right: ghostFrameInset.right + 8 }}
          aria-live="polite"
        >
          <Ghost size={13} strokeWidth={2.5} aria-hidden />
          <span className="text-[10px] font-black uppercase tracking-widest">Ghost</span>
          {loopMode !== "off" ? (
            <LoopModeSwapIcon mode={loopMode} size={12} className="text-[color:var(--accent)]" />
          ) : null}
          {ghostToggleLabel ? (
            <span className="text-[10px] font-semibold tracking-wide text-white/50">{ghostToggleLabel}</span>
          ) : null}
        </div>
      ) : null}

      {showGhostHud ? (
        <>
          <GhostChapterReadout
            text={ghostReadoutText}
            flashKey={`${ghostHudIndex}|${loopMode}|${ghostOpacity}|${ghostHudStep}|${chapterDone?.nonce ?? 0}`}
            style={{
              top: ghostFrameInset.top + 10,
              left: ghostFrameInset.right + 12,
              right: ghostFrameInset.right + 150,
            }}
          />
          <GhostChapterEdge
            layout={ghostEdgeLayout(chapters, ghostEdgeDuration, currentTime)}
            visible={!isPaused}
            style={{ left: ghostFrameInset.right, right: ghostFrameInset.right, bottom: ghostFrameInset.top }}
          />
        </>
      ) : null}

      <AnimatePresence>
        {miniSbScrubBar && sponsorBlock.skipPrompt && (
          <SponsorBlockSkipButton
            key={`${sponsorBlock.skipPrompt.kind}:${sponsorBlock.skipPrompt.category}`}
            prompt={sponsorBlock.skipPrompt}
            onClick={sponsorBlock.handleSkipPromptClick}
          />
        )}
      </AnimatePresence>

      {playingFile && !playingAudioOnly && endDimOpacity > 0 && !ghostMode && (
        <div
          className="absolute inset-0 z-[53] pointer-events-none bg-black transition-opacity duration-150"
          style={{ opacity: endDimOpacity }}
          aria-hidden
        />
      )}

      <AnimatePresence>
        {endScreen && playingFile && !playingAudioOnly && (
          <VideoEndScreen
            key={`mini-video-end-screen-${endScreen.phase}`}
            phase={endScreen.phase}
            suggestions={endScreen.suggestions}
            autoplayArmed={endScreen.autoplayArmed}
            compact={!isLargeMode}
            onSelect={handleEndScreenSelect}
            onCancelTimer={handleEndScreenCancelTimer}
            onPlayNow={handleEndScreenPlayNow}
            onCardHoverChange={handleEndCardHoverChange}
            onHide={handleEndCardsHide}
          />
        )}
      </AnimatePresence>

      <PlayerCenterFeedback feedback={centerFeedback} compact={isCompactMode} />
      <PlayerSkipFlash flash={skipFlash} compact={!isLargeMode} />

      {/* Top Controls Strip */}
      <div className={`absolute top-0 left-0 right-0 h-12 z-[100] flex items-center justify-between px-3 pointer-events-none group-hover/mini:opacity-100 opacity-0 transition-opacity duration-300 ${(isMicroMode || isTinyMode || ghostMode) ? 'hidden' : ''}`}>
        {!isCompactMode && playingFile ? (
          <Tooltip text="Toggle Media Selector" disabled={isSmallMode}>
            <button 
              onClick={() => setIsMediaSelectorOpen(!isMediaSelectorOpen)}
              className={`p-1.5 pointer-events-auto transition-colors ${isMediaSelectorOpen ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
            >
              <Icon icon="tabler:library" width={18} height={18} />
            </button>
          </Tooltip>
        ) : (
          <div className="w-8" />
        )}
        
        <div 
          className="flex-1 h-full cursor-move pointer-events-auto relative"
          onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              getCurrentWindow().startDragging();
          }}
        />

        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 grid grid-rows-2 grid-flow-col gap-1 opacity-20 pointer-events-none">
          {[...Array(8)].map((_, i) => <div key={i} className="w-0.5 h-0.5 bg-white rounded-full" />)}
        </div>

        <div className="flex items-center space-x-1 pointer-events-auto">
          {!isCompactMode && playingFile && (
            <Tooltip text="Back to App" disabled={isSmallMode}>
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  const media = mediaRef.current;
                  const payload: SendToMainPayload = {
                    file: playingFile,
                    currentTime: media?.currentTime ?? 0,
                    paused: media ? media.paused : true,
                    playbackSpeed,
                    volume: volumeLabel / 100,
                    muted: isMuted,
                  };
                  if (media && playingFile) {
                    writePlaybackPos(playingFile.path, media.currentTime, media.duration);
                  }
                  const { emit } = await import("@tauri-apps/api/event");
                  await emit("send-to-main", payload);
                  const main = await WebviewWindow.getByLabel("main");
                  await main?.setFocus().catch(console.error);
                  await closeVideoMiniFromMini();
                }}
                className="p-1.5 text-stone-400 hover:text-[color:var(--accent)] transition-colors"
              >
                <ExternalLink size={16} strokeWidth={2.5} />
              </button>
            </Tooltip>
          )}
          {!isCompactMode && playingFile && playingAudioOnly && isProbablyWindows && (
            <Tooltip text="Windows Sound Settings" disabled={isSmallMode}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openWindowsSoundSettings();
                }}
                className="p-1.5 text-stone-400 hover:text-[color:var(--accent)] transition-colors"
              >
                <Speaker size={16} strokeWidth={2.5} aria-hidden />
              </button>
            </Tooltip>
          )}
          {canGhost && (
            <Tooltip text={ghostToggleLabel ? `Ghost mode (${ghostToggleLabel})` : "Ghost mode"}>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!canGhostRef.current) return;
                  noteManualToggle();
                  setGhostMode(true);
                }}
                className="p-1.5 text-stone-400 hover:text-white transition-colors"
                aria-label="Ghost mode: clicks pass through to the window behind"
              >
                <Ghost size={16} strokeWidth={2.5} aria-hidden />
              </button>
            </Tooltip>
          )}
          <Tooltip text={isPinned ? "Unpin Window" : "Pin Window"} disabled={isSmallMode || isCompactMode}>
            <button 
              onClick={async () => {
                const newPinned = !isPinned;
                setIsPinned(newPinned);
                localStorage.setItem("miniplayer-pinned", newPinned.toString());
                await getCurrentWindow().setAlwaysOnTop(newPinned);
              }}
              className={`p-1.5 transition-colors ${isPinned ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
            >
              <Pin size={16} strokeWidth={2.5} className={isPinned ? 'fill-current' : ''} />
            </button>
          </Tooltip>

          <Tooltip text="Close Player" disabled={isSmallMode || isCompactMode}>
            <button 
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void closeVideoMiniFromMini();
              }} 
              className="p-1.5 text-stone-400 hover:text-white transition-colors"
            >
              <Icon icon="tabler:x" width={18} height={18} />
            </button>
          </Tooltip>
        </div>
      </div>

      <motion.div 
        animate={{ bottom: showGallery ? 112 : 0 }}
        transition={{ type: "spring", damping: 30, stiffness: 200 }}
        className={`absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-center ${ghostMode ? "" : miniNavMode === "music" ? "bg-[var(--music-bg)]" : "bg-black"}`}
      >
        {/* Cover art backdrop: audio-only and layouts where video is not shown (not large-mode video). */}
        {playingFile && coverArtSrc && (playingAudioOnly || isSmallMode || isCompactMode) && (
          <>
            {/* Small / compact: full-bleed art with horizontal fade into the chrome (no letterboxed brick). */}
            {(isSmallMode || isCompactMode) && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
                <img
                  src={convertFileSrc(coverArtSrc)}
                  alt=""
                  className="h-full w-full object-cover object-left"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-black/40 via-30% to-black to-60%" />
                {isCompactMode && (
                  <div
                    className={`absolute inset-0 bg-gradient-to-t from-black/75 to-black/35 transition-opacity duration-200 ${
                      isHovering || isDragging ? "opacity-100" : "opacity-0"
                    }`}
                    aria-hidden
                  />
                )}
              </div>
            )}

            {/* Large audio: cover fills the frame; controls sit on a bottom scrim (no letterboxed card). */}
            {isLargeMode && playingAudioOnly && (
              <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
                <img
                  src={convertFileSrc(coverArtSrc)}
                  alt=""
                  className="h-full w-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-b from-black/35 via-black/55 to-black/95" />
                <div className="absolute inset-0 bg-gradient-to-r from-transparent via-black/25 to-black/70" />
              </div>
            )}
          </>
        )}

         {playingFile ? (
            <>
              {playingAudioOnly ? (
                <>
                  <audio
                    key={playingFile.path}
                    ref={mediaRef}
                    className="absolute w-px h-px opacity-0 pointer-events-none"
                    preload="metadata"
                    autoPlay
                    src={convertFileSrc(playingFile.path)}
                    onPause={() => setIsPaused(true)}
                    onPlay={() => {
                      setIsPaused(false);
                      setIsGalleryHovered(false);
                      if (mediaRef.current) {
                        applyMediaOutputState(
                          mediaRef.current,
                          (volumeLabel / 100) * endFadeGainRef.current,
                          isMuted,
                        );
                      }
                    }}
                    onCanPlay={(e) =>
                      applyMediaOutputState(
                        e.currentTarget,
                        (volumeLabel / 100) * endFadeGainRef.current,
                        isMuted,
                      )
                    }
                    onLoadedData={(e) =>
                      applyMediaOutputState(
                        e.currentTarget,
                        (volumeLabel / 100) * endFadeGainRef.current,
                        isMuted,
                      )
                    }
                    onLoadedMetadata={(e) => applyInitialMediaSeek(e.currentTarget)}
                    onEnded={() => {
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
                    }}
                    onTimeUpdate={handleTimeUpdate}
                    onSeeked={handleSeeked}
                  />
                  {prefetchMini && nextMini && (
                    <audio
                      preload="auto"
                      src={convertFileSrc(nextMini.path)}
                      className="absolute w-px h-px opacity-0 pointer-events-none"
                      aria-hidden
                    />
                  )}
                </>
              ) : (
                <div
                  ref={videoSurfaceRef}
                  data-zoom={freezeZoom.dataZoom}
                  className="freeze-zoom-viewport relative z-10 flex h-full w-full min-h-0 items-center justify-center transition-opacity duration-200"
                  style={{ opacity: mediaBlendOpacity }}
                  onMouseDown={isLargeMode && !freezeZoom.zoomed ? handleMiniVideoMouseDown : undefined}
                  onMouseUp={isLargeMode ? handleMiniVideoMouseUpLeave : undefined}
                  onMouseLeave={isLargeMode ? handleMiniVideoMouseUpLeave : undefined}
                >
                  {isLargeMode && isPaused && !ghostMode && (
                    <canvas
                      ref={ambientCanvasRef}
                      className="pointer-events-none absolute inset-[-15%] z-0 h-[130%] w-[130%] opacity-50 blur-[100px]"
                      aria-hidden
                    />
                  )}
                  <video
                    ref={mediaRef as React.RefObject<HTMLVideoElement>}
                    autoPlay
                    playsInline
                    preload="metadata"
                    poster={coverArtSrc ? convertFileSrc(coverArtSrc) : undefined}
                    data-zoom={freezeZoom.dataZoom}
                    className={`${!isLargeMode ? "hidden" : "h-full w-full object-contain"} freeze-zoom-media cursor-pointer pointer-events-auto`}
                    style={freezeZoom.mediaStyle}
                    src={convertFileSrc(playingFile.path)}
                    onPause={() => setIsPaused(true)}
                    onPlay={() => {
                      setIsPaused(false);
                      setIsGalleryHovered(false);
                      if (mediaRef.current) {
                        applyMediaOutputState(
                          mediaRef.current,
                          (volumeLabel / 100) * endFadeGainRef.current,
                          isMuted,
                        );
                      }
                    }}
                    onCanPlay={(e) =>
                      applyMediaOutputState(
                        e.currentTarget,
                        (volumeLabel / 100) * endFadeGainRef.current,
                        isMuted,
                      )
                    }
                    onLoadedData={(e) =>
                      applyMediaOutputState(
                        e.currentTarget,
                        (volumeLabel / 100) * endFadeGainRef.current,
                        isMuted,
                      )
                    }
                    onLoadedMetadata={(e) => {
                      const v = e.currentTarget as HTMLVideoElement;
                      setVideoDims(v.videoWidth > 0 && v.videoHeight > 0 ? { w: v.videoWidth, h: v.videoHeight } : null);
                      applyInitialMediaSeek(v);
                    }}
                    onEnded={() => {
                      handleVideoPlaybackEnded();
                    }}
                    onTimeUpdate={handleTimeUpdate}
                    onSeeking={() => {
                      ghostPrevTimeRef.current = null;
                    }}
                    onSeeked={handleSeeked}
                    onClick={() => freezeZoom.handleClick(togglePlay)}
                    onDoubleClick={() => freezeZoom.handleDoubleClick(() => {})}
                    onAuxClick={(e) => {
                      if (e.button === 1 && mediaRef.current) {
                        getCurrentWindow().setFocus();
                        const nextMuted = !mediaRef.current.muted;
                        mediaRef.current.muted = nextMuted;
                        setIsMuted(nextMuted);
                        showCenterFeedback({
                          kind: "volume",
                          level: volumeLabel / 100,
                          muted: nextMuted,
                        });
                      }
                    }}
                  >
                    {/* Subtitles only render in expanded mode */}
                    {isLargeMode &&
                      subtitleTracks.map((t, i) => (
                        <track
                          key={`${playingFile?.path ?? ""}:${t.lang}:${i}`}
                          kind="subtitles"
                          src={t.src}
                          srcLang={t.lang}
                          label={t.label}
                        />
                      ))}
                  </video>
                  <AnimatePresence>
                    {isPressing && isLargeMode && (
                      <motion.div
                        initial={{ opacity: 0, y: -12, x: "-50%" }}
                        animate={{ opacity: 1, y: 0, x: "-50%" }}
                        exit={{ opacity: 0, y: -12, x: "-50%" }}
                        className="absolute top-[16%] left-1/2 z-[100] px-4 py-1.5 bg-black/50 backdrop-blur-md border border-white/10 rounded-full flex items-center gap-2 pointer-events-none"
                      >
                        <Icon icon="tabler:player-play-filled" className="w-3.5 h-3.5 text-white" />
                        <span className="text-[10px] font-black tracking-widest text-white uppercase">
                          {isPressing === "right" ? "2.0x" : "0.5x"}
                        </span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isLargeMode && (
                    <FreezeZoomPill
                      scale={freezeZoom.scale}
                      onReset={freezeZoom.reset}
                      className="right-4 top-14"
                    />
                  )}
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
              )}
              {playingAudioOnly && isLargeMode && (
                <button
                  type="button"
                  className="absolute inset-0 z-20 cursor-pointer pointer-events-auto bg-transparent"
                  onClick={togglePlay}
                  onAuxClick={(e) => {
                    if (e.button === 1 && mediaRef.current) {
                      getCurrentWindow().setFocus();
                      const nextMuted = !mediaRef.current.muted;
                      mediaRef.current.muted = nextMuted;
                      setIsMuted(nextMuted);
                      showCenterFeedback({
                        kind: "volume",
                        level: volumeLabel / 100,
                        muted: nextMuted,
                      });
                    }
                  }}
                  aria-label={isPaused ? "Play" : "Pause"}
                />
              )}

              <AnimatePresence mode="wait">
                {isLargeMode && (
                  <motion.div
                    key="large"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    className="absolute inset-0 pointer-events-none"
                  >
                    <AnimatePresence>
                      {descriptionOpen && !ghostMode && !playingAudioOnly && (
                        <motion.div
                          key="mini-description"
                          initial={{ opacity: 0, y: 12 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 12 }}
                          transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                          className={`absolute inset-x-0 top-0 z-[15] flex flex-col bg-black/80 backdrop-blur-xl pointer-events-auto ${isMini ? "pt-11" : "pt-12"}`}
                          // Runs 24px under the stack so its rounded top corners sit over this fill, not the window behind.
                          style={{ bottom: Math.max(0, controlsStackHeight - 24) }}
                          // The window wheel handler turns scrolling into volume.
                          onWheel={(e) => e.stopPropagation()}
                        >
                          <div
                            className={`rf-scrollbar min-h-0 flex-1 overflow-x-hidden overflow-y-auto [mask-image:linear-gradient(to_bottom,transparent,black_10px,black_calc(100%-28px),transparent)] ${isMini ? "px-4" : "px-6"} mb-6 pb-8 pt-3`}
                          >
                            <DescriptionText
                              text={descriptionText}
                              loading={descriptionLoading}
                              viewCount={descriptionViews}
                              uploadDate={descriptionDate}
                              durationSec={scrubDuration}
                              onSeek={seekToTimeSeconds}
                              compact
                            />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                    <AnimatePresence>
                      {controlsVisible && (
                    <motion.div
                      key="large-controls"
                      ref={attachControlsStack}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ type: "spring", damping: 30, stiffness: 200 }}
                      className={`absolute bottom-0 left-0 right-0 bg-black/60 backdrop-blur-xl rounded-t-[24px] ${isMini ? 'py-2.5 px-4 space-y-3' : isNarrow ? 'py-3.5 px-5 space-y-3.5' : 'py-4 px-6 space-y-4'} flex flex-col border-t border-white/5 shadow-2xl z-20 pointer-events-auto`}
                      onMouseEnter={() => {
                        setIsHovering(true);
                        if (isPaused) setIsGalleryHovered(true);
                      }}
                    >
                      {/* True Squiggly Line Progress Area */}
                      <div 
                        ref={attachScrubStrip}
                        className={`w-full ${isMini ? 'h-5' : 'h-8'} cursor-pointer relative group flex items-center`}
                        onMouseDown={handleScrubberBarMouseDown}
                        onMouseMove={handleMouseMoveScrubber}
                        onMouseLeave={handleScrubberMouseLeave}
                      >
                        <AnimatePresence>
                          {hoverProgress !== null &&
                            !chapters &&
                            isFinite(duration) &&
                            duration > 0 && (
                              <ScrubHoverPreview
                                hoverTimeSec={hoverProgress * duration}
                                duration={duration}
                                spritePaths={scrubberThumbs}
                                formatTime={formatDuration}
                                cursorPercent={hoverProgress * 100}
                                thumbWidth={128}
                                sbOverlay={
                                  sbOverlayActive ? sponsorBlock.scrubOverlay : undefined
                                }
                              />
                            )}
                        </AnimatePresence>

                        {chapters && chapters.length >= 2 && (duration > 0 || (playingFile?.duration ?? 0) > 0) ? (
                          <ChapterScrubber
                            chapters={chapters}
                            duration={duration > 0 ? duration : (playingFile?.duration ?? 0)}
                            currentTime={currentTime}
                            bufferedPercent={buffered}
                            playedPercent={scrubBarProgressPct}
                            hoverPercent={hoverProgress !== null ? hoverProgress * 100 : null}
                            isHovering={hoverProgress !== null}
                            isScrubbing={scrubPreviewRatio !== null}
                            scrubberThumbs={scrubberThumbs}
                            formatTime={formatDuration}
                            onMouseDown={handleScrubberBarMouseDown}
                            onMouseMove={handleMouseMoveScrubber}
                            onMouseLeave={handleScrubberMouseLeave}
                            overlay={sbOverlayActive ? sponsorBlock.scrubOverlay : undefined}
                          />
                        ) : (
                          <div className="relative w-full overflow-visible">
                            <div
                              className={`w-full rounded-full relative overflow-hidden transition-all duration-300 ${isMini ? (hoverProgress !== null || scrubPreviewRatio !== null ? 'h-3' : 'h-1.5') : (hoverProgress !== null || scrubPreviewRatio !== null ? 'h-4' : 'h-2')} rf-scrub-groove`}
                            >
                              {sbOverlayActive && (
                                <SponsorBlockScrubOverlay
                                  duration={scrubDuration}
                                  overlay={sponsorBlock.scrubOverlay}
                                />
                              )}
                              <div className="rf-scrub-buffered absolute top-0 left-0 h-full rounded-full" style={{ width: `${buffered}%` }} />
                              {hoverProgress !== null && (
                                <div className="rf-scrub-hover absolute top-0 left-0 h-full rounded-full pointer-events-none" style={{ width: `${hoverProgress * 100}%` }} />
                              )}
                              <div className="rf-scrub-played absolute top-0 left-0 h-full rounded-full" style={{ width: `${scrubBarProgressPct}%` }} />
                            </div>
                            <div
                              className={`rf-scrub-knob absolute top-1/2 ${isMini ? 'w-3 h-3' : 'w-3.5 h-3.5'} rounded-full pointer-events-none z-20`}
                              style={{
                                left: `${scrubBarProgressPct}%`,
                                transform: `translate(-50%, -50%) scale(${hoverProgress !== null || scrubPreviewRatio !== null ? 1 : 0})`,
                              }}
                            />
                          </div>
                        )}
                      </div>
                      
                      <div className="flex items-center justify-between">
                        <div className={`flex items-center ${isMini ? 'space-x-3' : 'space-x-4'}`}>
                          <Tooltip text="Rewind 15s" disabled={isSmallMode}>
                            <button onClick={() => seek(-15)} className="text-stone-400 transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><Icon icon="tabler:rewind-backward-15" width={isMini ? 16 : 22} /></button>
                          </Tooltip>
                          
                          <Tooltip text={isPaused ? "Play" : "Pause"} disabled={isSmallMode}>
                            <button onClick={togglePlay} className="text-[color:var(--accent)] transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><PlayPauseMorphIcon playing={!isPaused} size={isMini ? 16 : 20} /></button>
                          </Tooltip>

                          <Tooltip text="Forward 15s" disabled={isSmallMode}>
                            <button onClick={() => seek(15)} className="text-stone-400 transition" onMouseEnter={(e) => e.currentTarget.style.color = 'var(--accent)'} onMouseLeave={(e) => e.currentTarget.style.color = ''}><Icon icon="tabler:rewind-forward-15" width={isMini ? 16 : 22} /></button>
                          </Tooltip>

                          <Tooltip text={loopModeAriaLabel(loopMode)} disabled={isSmallMode}>
                            <button 
                              onClick={cycleLoop}
                              className={`transition-all p-1 rounded-lg ${loopMode !== "off" ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
                            >
                              <LoopModeSwapIcon mode={loopMode} size={isMini ? 16 : 20} />
                            </button>
                          </Tooltip>

                          {/* Subtitles Toggle */}
                          {!playingAudioOnly && subtitleTracks.length > 0 && (
                            <div className="relative flex items-center">
                              <Tooltip text="Subtitles" disabled={isSmallMode}>
                                <button
                                  onClick={() => {
                                    if (subtitleTracks.length > 1) {
                                      setShowSubtitleMenu(!showSubtitleMenu);
                                    } else {
                                      const only = subtitleTracks[0];
                                      if (isSubtitlesEnabled) {
                                        setIsSubtitlesEnabled(false);
                                      } else {
                                        setSelectedSubtitleLang(only.lang);
                                        setIsSubtitlesEnabled(true);
                                        writeSubtitlePreferredLang(only.lang);
                                      }
                                    }
                                  }}
                                  className={`transition-all p-1 rounded-lg active:scale-90 ${isSubtitlesEnabled ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
                                >
                                  <Icon 
                                    icon={isSubtitlesEnabled ? "streamline-ultimate:subtitles-bold" : "streamline-ultimate:subtitles"} 
                                    width={isMini ? 16 : 20} 
                                  />
                                </button>
                              </Tooltip>
                              
                              <AnimatePresence>
                                {showSubtitleMenu && (
                                  <motion.div
                                    initial={{ opacity: 0, y: 8, scale: 0.95 }}
                                    animate={{ opacity: 1, y: 0, scale: 1 }}
                                    exit={{ opacity: 0, y: 8, scale: 0.95 }}
                                    transition={{ duration: 0.15 }}
                                    className="absolute bottom-full mb-3 right-0 bg-stone-950/95 backdrop-blur-xl border border-white/10 rounded-2xl overflow-hidden shadow-2xl min-w-[120px] z-[110] p-1.5"
                                  >
                                    <button
                                      onClick={() => {
                                        setIsSubtitlesEnabled(false);
                                        setShowSubtitleMenu(false);
                                      }}
                                      className={`w-full px-3 py-1.5 text-left text-[9px] font-black tracking-widest transition-colors rounded-xl flex items-center justify-between ${!isSubtitlesEnabled ? "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]" : "text-stone-400 hover:bg-white/5 hover:text-white"}`}
                                    >
                                      <span>OFF</span>
                                      {!isSubtitlesEnabled && <Icon icon="tabler:check" width={10} />}
                                    </button>
                                    <div className="h-px bg-white/5 my-1 mx-2" />
                                    {subtitleTracks.map((track) => (
                                      <button
                                        key={track.lang + track.src}
                                        onClick={() => {
                                          setSelectedSubtitleLang(track.lang);
                                          setIsSubtitlesEnabled(true);
                                          writeSubtitlePreferredLang(track.lang);
                                          setShowSubtitleMenu(false);
                                        }}
                                        className={`w-full px-3 py-1.5 text-left text-[9px] font-black tracking-widest transition-colors rounded-xl flex items-center justify-between ${isSubtitlesEnabled && selectedSubtitleLang === track.lang ? "bg-[color:var(--accent)] text-[color:var(--rf-on-accent)]" : "text-stone-400 hover:bg-white/5 hover:text-white"}`}
                                      >
                                        <span className="truncate mr-2">{track.label.toUpperCase()}</span>
                                        {isSubtitlesEnabled && selectedSubtitleLang === track.lang && <Icon icon="tabler:check" width={10} />}
                                      </button>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </div>
                          )}

                          {!playingAudioOnly && (
                            <Tooltip text="Description" disabled={isSmallMode}>
                              <button
                                type="button"
                                onClick={() => setDescriptionOpen((open) => !open)}
                                className={`transition-all p-1 rounded-lg active:scale-90 ${descriptionOpen ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white'}`}
                                aria-label="Description"
                              >
                                <ScrollText size={isMini ? 16 : 20} strokeWidth={2} />
                              </button>
                            </Tooltip>
                          )}
                        </div>
                        <div className={`${isMini ? "text-[8px]" : "text-[10px]"} font-bold text-stone-500 tracking-wider tabular-nums`}>
                          <span className="text-stone-300">{formatDuration(currentTime)}</span>
                          <span className="text-stone-600 mx-1">/</span>
                          <span>{scrubDuration > 0 ? formatDuration(scrubDuration) : "0:00"}</span>
                        </div>
                        <div className={`flex items-center ${isMini ? 'space-x-1.5' : 'space-x-2'} text-stone-500`}>
                          <div className={`flex items-center ${isMini ? 'space-x-1' : 'space-x-2'}`}>
                            <MiniVolumeIcon
                              size={isMini ? 12 : 16}
                              muted={isMuted}
                              volumePercent={isMuted ? 0 : volumeLabel}
                              className={isMuted ? "text-[color:var(--accent)] opacity-50" : undefined}
                            />
                            <span className={`${isMini ? 'text-[8px]' : 'text-[10px]'} font-bold`}>{isMuted ? "MUTED" : `${volumeLabel}%`}</span>
                          </div>
                        </div>
                      </div>
                    </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )}

                {isSmallMode && (
                  <motion.div
                    key="small"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="absolute inset-0 pl-[min(42%,9.5rem)] pr-6 flex flex-col justify-center pointer-events-none"
                  >
                     <div className="flex items-center justify-between mb-2">
                        <div className="min-w-0 flex-1 mr-4">
                          <MarqueeText text={playingFile.name} className="text-[11px] font-black text-stone-100/95 uppercase tracking-widest" />
                        </div>
                        <Waveform isPaused={isPaused} mutedBars />
                     </div>
                     <div className="w-full h-1.5 bg-white/25 rounded-full relative overflow-hidden mb-4 pointer-events-auto cursor-pointer" onMouseDown={handleScrubberBarMouseDown}>
                        {sbOverlayActive && (
                          <SponsorBlockScrubOverlay
                            duration={scrubDuration}
                            overlay={sponsorBlock.scrubOverlay}
                          />
                        )}
                        <div className="absolute top-0 left-0 h-full bg-white/35 rounded-full" style={{ width: `${buffered}%` }} />
                        <div 
                           className="absolute top-0 left-0 h-full bg-[color:var(--accent)] rounded-full shadow-[0_0_10px_color-mix(in_srgb,var(--accent),transparent_55%)]"
                           style={{ width: `${scrubBarProgressPct}%` }}
                        />
                     </div>
                     <div className={`flex items-center justify-center ${winSize.width < 380 ? 'space-x-4' : 'space-x-8'} text-stone-200 pointer-events-auto transition-all`}>
                        <button onClick={() => seek(-15)} className="text-stone-400 hover:text-[color:var(--accent)] transition-all active:scale-90">
                          <Icon icon="tabler:rewind-backward-15" width={winSize.width < 380 ? 18 : 22} />
                        </button>
                        <button onClick={togglePlay} className="text-[color:var(--accent)] hover:scale-110 active:scale-90 transition-all"><PlayPauseMorphIcon playing={!isPaused} size={winSize.width < 380 ? 20 : 24} /></button>
                        <button onClick={() => seek(15)} className="text-stone-400 hover:text-[color:var(--accent)] transition-all active:scale-90">
                          <Icon icon="tabler:rewind-forward-15" width={winSize.width < 380 ? 18 : 22} />
                        </button>
                        <button 
                          onClick={cycleLoop}
                          className={`transition-all p-1 rounded-lg active:scale-90 ${loopMode !== "off" ? 'bg-[color:var(--accent)]/20' : 'opacity-40 hover:opacity-100'}`}
                          data-tooltip={loopModeAriaLabel(loopMode)}
                          aria-label={loopModeAriaLabel(loopMode)}
                        >
                          <LoopModeSwapIcon mode={loopMode} size={winSize.width < 380 ? 16 : 20} />
                        </button>
                     </div>
                  </motion.div>
                )}

                {isCompactMode && !isMicroMode && !isTinyMode && (
                  <motion.div
                    key="compact"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 12 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="absolute inset-0 pointer-events-none"
                  >

                    {/* Cover Art and Metadata Row */}
                    <motion.div 
                      animate={{ top: isHovering ? 36 : 16 }}
                      transition={{ duration: 0.25, ease: "easeOut" }}
                      className="absolute left-0 right-0 h-14 flex items-center justify-between px-3 z-10 pointer-events-none"
                    >
                      <div className="w-[min(38%,5.25rem)] shrink-0" />
                      {/* Text Info: Title and Artist */}
                      <div className="flex-1 min-w-0 flex flex-col justify-center pointer-events-auto">
                        <MarqueeText text={getTrackTitle(playingFile)} className="text-[12px] font-bold text-stone-100 leading-tight" />
                        {activeChapter ? (
                          <div className="text-[10px] text-stone-400 leading-tight truncate mt-0.5">
                            {activeChapter.chapter.title}
                          </div>
                        ) : (
                          getArtistName(playingFile) && (
                            <div className="text-[10px] text-stone-400 leading-tight truncate mt-0.5">
                              {getArtistName(playingFile)}
                            </div>
                          )
                        )}
                      </div>

                      {/* Morphing circle visualizer on the right */}
                      <div className="shrink-0 flex items-center justify-center ml-2 pointer-events-auto">
                        <Waveform isPaused={isPaused} />
                      </div>
                    </motion.div>

                    {/* Bottom controls row — grid keeps play centered when volume expands */}
                    <div className="absolute bottom-1.5 left-3 right-3 h-10 grid grid-cols-[auto_1fr_auto] items-center gap-2 z-10 pointer-events-none">
                      {/* Left: Volume Slider Wrapper */}
                      <div className="pointer-events-auto flex items-center justify-start min-w-0">
                        <div 
                          onMouseEnter={() => setIsVolumeHovered(true)}
                          onMouseLeave={() => setIsVolumeHovered(false)}
                          className={`relative z-20 flex items-center group/vol shrink-0 ${isUltraCompact ? "w-6 h-6" : "w-8 h-8"} justify-center`}
                        >
                          <button 
                            onClick={() => {
                              if (mediaRef.current) {
                                const nextMuted = !isMuted;
                                mediaRef.current.muted = nextMuted;
                                setIsMuted(nextMuted);
                              }
                            }}
                            className={`text-stone-400 hover:text-white transition-colors active:scale-95 flex items-center justify-center ${outerBtnSize} z-30`}
                            data-tooltip={isMuted ? "Unmute" : "Mute"}
                            aria-label={isMuted ? "Unmute" : "Mute"}
                          >
                            <MiniVolumeIcon
                              size={outerIconSize}
                              muted={isMuted}
                              volumePercent={isMuted ? 0 : volumeLabel}
                            />
                          </button>
                          {/* Sliding range input overlays sibling buttons */}
                          <div className={`absolute ${isUltraCompact ? "left-6" : "left-8"} top-1/2 -translate-y-1/2 w-0 overflow-hidden group-hover/vol:w-20 transition-all duration-300 ease-out flex items-center h-8 pl-2 z-20 pointer-events-none group-hover/vol:pointer-events-auto`}>
                            <Slider
                              label="Volume"
                              level={isMuted ? 0 : volumeLabel / 100}
                              onChange={(level) => {
                                const val = Math.round(level * 100);
                                if (mediaRef.current) {
                                  setIsMuted(false);
                                  setVolumeLabel(val);
                                  localStorage.setItem("miniplayer-volume", (val / 100).toString());
                                  applyMediaOutputState(
                                    mediaRef.current,
                                    (val / 100) * endFadeGainRef.current,
                                    false,
                                  );
                                }
                              }}
                              thumbFill="#1D1613"
                              className="w-16 shrink-0"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Center Cluster: Shuffle, Rewind, Play/Pause, Forward, Loop */}
                      <div className={`pointer-events-auto flex items-center justify-center justify-self-center ${buttonSpacing}`}>
                        {/* 1. Shuffle */}
                        <button 
                          type="button"
                          onClick={toggleShuffle}
                          className={`relative z-10 transition-all duration-300 ease-out active:scale-90 p-1 flex items-center justify-center ${controlBtnSize} shrink-0 ${isShuffling ? "text-[color:var(--accent)]" : "text-stone-400 hover:text-white"} ${isVolumeHovered ? "opacity-0 invisible pointer-events-none" : "opacity-100 visible"}`}
                          data-tooltip={isShuffling ? "Disable shuffle" : "Shuffle"}
                          aria-label={isShuffling ? "Disable shuffle" : "Shuffle"}
                        >
                          <Icon icon="tabler:arrows-shuffle" width={controlIconWidth} />
                        </button>

                        {/* 2. Rewind 15s */}
                        <button 
                          onClick={() => seek(-15)} 
                          className={`relative z-10 text-stone-400 hover:text-white transition-all duration-300 ease-out active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0 ${isVolumeHovered ? "opacity-0 invisible pointer-events-none" : "opacity-100 visible"}`}
                          data-tooltip="Rewind 15s"
                          aria-label="Rewind 15s"
                        >
                          <Icon icon="tabler:rewind-backward-15" width={rewindForwardIconWidth} />
                        </button>

                        {/* 3. Play/Pause (Spotify style circle, using accent color) */}
                        <button 
                          onClick={togglePlay} 
                          className={`relative z-10 bg-[color:var(--accent)] hover:brightness-110 text-stone-950 transition-all duration-300 active:scale-95 flex items-center justify-center ${playBtnSize} rounded-full shrink-0`}
                          data-tooltip={isPaused ? "Play" : "Pause"}
                          aria-label={isPaused ? "Play" : "Pause"}
                        >
                          <PlayPauseMorphIcon playing={!isPaused} size={playIconSize} className={isPaused ? "ml-0.5" : undefined} />
                        </button>

                        {/* 4. Forward 15s */}
                        <button 
                          onClick={() => seek(15)} 
                          className={`relative z-10 text-stone-400 hover:text-white transition-all duration-300 active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0`}
                          data-tooltip="Forward 15s"
                          aria-label="Forward 15s"
                        >
                          <Icon icon="tabler:rewind-forward-15" width={rewindForwardIconWidth} />
                        </button>

                        {/* 5. Loop */}
                        <button 
                          onClick={cycleLoop}
                          className={`relative z-10 transition-all p-1 active:scale-90 flex items-center justify-center ${controlBtnSize} shrink-0 ${loopMode !== "off" ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
                          data-tooltip={loopModeAriaLabel(loopMode)}
                          aria-label={loopModeAriaLabel(loopMode)}
                        >
                          <LoopModeSwapIcon mode={loopMode} size={controlIconWidth} />
                        </button>
                      </div>

                      {/* Right: Export / Back-to-main */}
                      <div className={`pointer-events-auto flex items-center justify-end ${isUltraCompact ? "w-6" : "w-8"}`}>
                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const media = mediaRef.current;
                            const payload: SendToMainPayload = {
                              file: playingFile,
                              currentTime: media?.currentTime ?? 0,
                              paused: media ? media.paused : true,
                              playbackSpeed,
                              volume: volumeLabel / 100,
                              muted: isMuted,
                            };
                            if (media && playingFile) {
                              writePlaybackPos(playingFile.path, media.currentTime, media.duration);
                            }
                            const { emit } = await import("@tauri-apps/api/event");
                            await emit("send-to-main", payload);
                            const main = await WebviewWindow.getByLabel("main");
                            await main?.setFocus().catch(console.error);
                            await closeVideoMiniFromMini();
                          }}
                          className={`relative z-10 text-stone-400 hover:text-white transition-colors flex items-center justify-center ${outerBtnSize} shrink-0`}
                          data-tooltip="Back to Library"
                          aria-label="Back to Library"
                        >
                          <ExternalLink size={outerIconSize} strokeWidth={2.5} />
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
                {(isMicroMode || isTinyMode) && (
                  <motion.div
                    key="micro"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="absolute inset-0 z-20 flex items-center pointer-events-none"
                  >
                    {/* Hover Sidebar (Left controls) */}
                    <div 
                      className={`absolute left-1.5 w-8 z-30 flex flex-col items-center justify-between ${isTinyMode ? "top-1 bottom-1 py-1" : "top-1.5 bottom-1.5 py-1.5"} transition-all duration-300 pointer-events-auto bg-stone-950/85 backdrop-blur-md border border-white/10 rounded-2xl
                        ${(isHovering || isDragging) ? "translate-x-0 opacity-100" : "-translate-x-12 opacity-0"}`}
                    >
                      {/* Top: Close Button */}
                      <button 
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void closeVideoMiniFromMini();
                        }}
                        className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
                        data-tooltip="Close Player"
                        aria-label="Close Player"
                      >
                        <Icon icon="tabler:x" width={16} height={16} />
                      </button>

                      {sidebarShowsBack ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void sendBackToMain();
                          }}
                          className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
                          data-tooltip="Back to Library"
                          aria-label="Back to Library"
                        >
                          <ExternalLink size={12} strokeWidth={2.5} />
                        </button>
                      ) : null}

                      <div 
                        className="w-6 h-6 flex items-center justify-center cursor-move text-stone-500 hover:text-stone-300 transition-colors"
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          setIsDragging(true);
                          getCurrentWindow().startDragging();
                        }}
                        data-tooltip="Drag Window"
                      >
                        <div className="grid grid-cols-2 gap-1 opacity-20 pointer-events-none">
                          {[...Array(8)].map((_, i) => <div key={i} className="w-0.5 h-0.5 bg-white rounded-full" />)}
                        </div>
                      </div>
                    </div>

                    {!isTinyMode && (
                      <div 
                        className={`absolute top-1.5 right-1.5 z-30 flex items-center gap-1 transition-all duration-300 pointer-events-auto
                          ${(isHovering || isDragging) ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2 pointer-events-none"}`}
                      >
                        {!sidebarShowsBack && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void sendBackToMain();
                            }}
                            className="w-6 h-6 flex items-center justify-center rounded-lg text-stone-400 hover:text-white hover:bg-white/10 active:scale-95 transition-all"
                            data-tooltip="Back to Library"
                            aria-label="Back to Library"
                          >
                            <ExternalLink size={12} strokeWidth={2.5} />
                          </button>
                        )}
                        <button 
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const newPinned = !isPinned;
                            setIsPinned(newPinned);
                            localStorage.setItem("miniplayer-pinned", newPinned.toString());
                            await getCurrentWindow().setAlwaysOnTop(newPinned);
                          }}
                          className={`w-6 h-6 flex items-center justify-center rounded-lg active:scale-95 transition-all
                            ${isPinned ? 'text-[color:var(--accent)] bg-[color:var(--accent)]/10' : 'text-stone-400 hover:text-white hover:bg-white/10'}`}
                          data-tooltip={isPinned ? "Unpin Window" : "Pin Window"}
                          aria-label={isPinned ? "Unpin Window" : "Pin Window"}
                        >
                          <Pin size={12} strokeWidth={2.5} className={isPinned ? 'fill-current' : ''} />
                        </button>
                      </div>
                    )}

                    <div className="w-full h-full relative overflow-hidden pointer-events-none">
                      <AnimatePresence mode="wait" initial={false}>
                        {isTinyMode ? (
                          /* Size 1 (Tiny Mode): Marquee Title/Artist on Left, Right Play & Next */
                          <motion.div 
                            key="tiny"
                            initial={{ opacity: 0, y: 8 }}
                            animate={{
                              opacity: 1,
                              y: 0,
                              paddingLeft: isHovering || isDragging ? 44 : 12,
                            }}
                            exit={{ opacity: 0, y: -8 }}
                            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 flex items-center justify-between pr-3 pointer-events-none"
                          >
                            <div className="flex items-center min-w-0 flex-1">
                              {/* Title & Artist (metadata block with Marquee scrolling) */}
                              <motion.div 
                                initial={{ opacity: 0, x: 8 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: 8 }}
                                transition={{ type: "spring", damping: 20, stiffness: 180 }}
                                className="flex-1 flex flex-col justify-center min-w-0 mr-3 pointer-events-auto text-left"
                              >
                                <MarqueeText 
                                  text={playingFile ? getTrackTitle(playingFile) : "No File"} 
                                  className="text-[11px] font-bold text-white leading-tight"
                                  layoutKey={isHovering || isDragging}
                                />
                                {playingFile && getArtistName(playingFile) && (
                                  <div className="w-full truncate text-[9px] text-stone-400 leading-normal mt-0.5">
                                    {getArtistName(playingFile)}
                                  </div>
                                )}
                              </motion.div>
                            </div>

                            {/* Right: Controls (Play & Next/Forward) */}
                            <div className="flex items-center space-x-2 pointer-events-auto shrink-0 pr-1">
                              {/* Play/Pause */}
                              <button 
                                onClick={togglePlay} 
                                className="w-7 h-7 rounded-full bg-[color:var(--accent)] hover:brightness-110 text-stone-950 flex items-center justify-center active:scale-95 transition-all duration-300"
                                data-tooltip={isPaused ? "Play" : "Pause"}
                                aria-label={isPaused ? "Play" : "Pause"}
                              >
                                <PlayPauseMorphIcon playing={!isPaused} size={12} className={isPaused ? "ml-0.5" : undefined} />
                              </button>

                              {/* Next track */}
                              <button 
                                onClick={skipToNextTrack} 
                                className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90 disabled:opacity-30"
                                data-tooltip="Next track"
                                aria-label="Next track"
                                disabled={!(playingAudioOnly ? nextMini : nextVideoMini)}
                              >
                                <Icon icon="tabler:player-skip-forward-filled" width={14} height={14} />
                              </button>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void sendBackToMain();
                                }}
                                className={`w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90 ${
                                  isHovering || isDragging ? "opacity-100" : "opacity-0 pointer-events-none"
                                }`}
                                data-tooltip="Back to Library"
                                aria-label="Back to Library"
                              >
                                <ExternalLink size={13} strokeWidth={2.5} />
                              </button>
                            </div>
                          </motion.div>
                        ) : (
                          /* Size 2 (Micro Mode): Controls only, right-aligned, hides Loop or Rewind under width thresholds */
                          <motion.div
                            key="micro"
                            initial={{ opacity: 0, y: -8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 8 }}
                            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                            className="absolute inset-0 flex items-center justify-end pr-10 pointer-events-none"
                            style={{ paddingLeft: "12px" }}
                          >
                            {/* Controls Area */}
                            <div className="flex items-center justify-center space-x-3 pointer-events-auto">
                              {/* Rewind */}
                              {winSize.width >= 210 && (
                                <button 
                                  onClick={() => seek(-15)} 
                                  className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90"
                                  data-tooltip="Rewind 15s"
                                  aria-label="Rewind 15s"
                                >
                                  <Icon icon="tabler:rewind-backward-15" width={16} />
                                </button>
                              )}

                              {/* Play/Pause (Spotify style circle, user accent color) */}
                              <button 
                                onClick={togglePlay} 
                                className="w-8 h-8 rounded-full bg-[color:var(--accent)] hover:brightness-110 text-stone-950 flex items-center justify-center active:scale-95 transition-all duration-300"
                                data-tooltip={isPaused ? "Play" : "Pause"}
                                aria-label={isPaused ? "Play" : "Pause"}
                              >
                                <PlayPauseMorphIcon playing={!isPaused} size={14} className={isPaused ? "ml-0.5" : undefined} />
                              </button>

                              {/* Forward */}
                              <button 
                                onClick={() => seek(15)} 
                                className="w-7 h-7 flex items-center justify-center text-stone-400 hover:text-white transition-all duration-300 active:scale-90"
                                data-tooltip="Forward 15s"
                                aria-label="Forward 15s"
                              >
                                <Icon icon="tabler:rewind-forward-15" width={16} />
                              </button>

                              {/* Loop */}
                              {winSize.width >= 250 && (
                                <button 
                                  onClick={cycleLoop}
                                  className={`w-7 h-7 flex items-center justify-center rounded-lg transition-all active:scale-90
                                    ${loopMode !== "off" ? 'text-[color:var(--accent)]' : 'text-stone-400 hover:text-white'}`}
                                  data-tooltip={loopModeAriaLabel(loopMode)}
                                  aria-label={loopModeAriaLabel(loopMode)}
                                >
                                  <LoopModeSwapIcon mode={loopMode} size={14} />
                                </button>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          ) : (           
            <motion.div className="w-full h-full overflow-y-auto overflow-x-hidden pt-16 pb-12 px-6 pointer-events-auto bg-stone-950/50 rounded-3xl rf-scrollbar">
              <div className="mb-4">
                <h2 className="mb-5 text-[20px] font-bold tracking-tight text-stone-100">Video library</h2>
                
                {videoLibraryEntries.length > 0 ? (
                  <div className="space-y-7">
                    {Object.entries(groupEntriesByDate(videoLibraryEntries)).map(([date, entries]) => (
                      <div key={date} className="space-y-3">
                        <h3 className="px-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-stone-500">{date}</h3>
                        <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                          {entries.map((entry) => {
                            const isPlaylist = entry.kind === "playlist";
                            const file = isPlaylist ? (entry as PlaylistCollection).items[0] : (entry as MediaFile);
                            if (!file) return null;
                            return (
                              <MediaStripCard
                                key={entry.path}
                                fluid
                                title={(isPlaylist ? (entry as PlaylistCollection).title : file.name).replace(/\.[^/.]+$/, "")}
                                poster={
                                  isPlaylist
                                    ? ((entry as PlaylistCollection).stackThumbnailPath || file.thumbnailPath || file.ruforgePosterPath)
                                    : (file.thumbnailPath ?? file.ruforgePosterPath)
                                }
                                playlistCount={isPlaylist ? (entry as PlaylistCollection).itemCount : null}
                                file={file}
                                active={false}
                                onSelect={handleSelectMedia}
                              />
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center py-20 opacity-20">
                    <img src={logo} className="w-16 h-16 rounded-2xl grayscale mb-4" alt="" />
                    <p className="text-[9px] text-stone-500 font-black uppercase tracking-[0.3em]">No Media Found</p>
                  </div>
                )}
              </div>
            </motion.div>
          )}
      </motion.div>

      {/* Bottom Interactive Area - Wraps library strip for stable hover state */}
      <div 
        className="absolute bottom-0 left-0 right-0 z-40 pointer-events-none flex flex-col justify-end"
        onMouseEnter={() => {
          if (isPaused) setIsGalleryHovered(true);
        }}
        onMouseLeave={() => setIsGalleryHovered(false)}
      >
        {/* Library Strip */}
        <motion.div 
           initial={false}
           animate={{ 
             y: showGallery ? 0 : 120,
             opacity: showGallery ? 1 : 0
           }}
           transition={{ type: "spring", damping: 30, stiffness: 200 }}
           className="w-full h-28 bg-[color:var(--rf-surface-deep)] flex flex-col overflow-hidden pointer-events-auto relative z-10"
        >
           <EdgeSquishScroll
             wrapItems={false}
             wheelScroll
             className="pointer-events-auto"
             contentClassName="h-28 items-center gap-2 px-3 pb-0"
           >
            {stripEntries.map((entry) => {
              const isPlaylist = entry.kind === 'playlist';
              const file = isPlaylist ? (entry as PlaylistCollection).items[0] : (entry as MediaFile);
              if (!file) return null;
              return (
                <MediaStripCard
                  key={entry.path}
                  title={(isPlaylist ? (entry as PlaylistCollection).title : file.name).replace(/\.[^/.]+$/, "")}
                  poster={
                    isPlaylist
                      ? ((entry as PlaylistCollection).stackThumbnailPath || file.thumbnailPath || file.ruforgePosterPath)
                      : (file.thumbnailPath ?? file.ruforgePosterPath)
                  }
                  playlistCount={isPlaylist ? (entry as PlaylistCollection).itemCount : null}
                  file={file}
                  active={playingFile?.path === file.path}
                  onSelect={handleSelectMedia}
                />
              );
            })}
            {videoLibraryEntries.length === 0 && (
              <p className="w-full text-center text-[12px] text-stone-500">nothing in your video library yet.</p>
            )}
         </EdgeSquishScroll>
      </motion.div>
      </div>

      {/* Resize Handle (Spotify Style) — hidden in full Video Library browse (fixed size) */}
      <AnimatePresence>
        {playingFile && isHovering && !ghostMode && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.4 }}
            exit={{ opacity: 0 }}
            whileHover={{ opacity: 1 }}
            className="absolute bottom-1 right-1 w-6 h-6 cursor-nwse-resize z-[150] flex items-center justify-center p-1"
            onMouseDown={(e) => {
              e.stopPropagation();
              // In Tauri v2, the method is startResizeDragging and directions are PascalCase
              // @ts-ignore
              getCurrentWindow().startResizeDragging("SouthEast").catch(console.error);
            }}
          >
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" xmlns="http://www.w3.org/2000/svg" className="text-stone-400">
              <line x1="12" y1="4" x2="4" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.8" />
              <line x1="12" y1="8" x2="8" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" opacity="0.5" />
            </svg>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
