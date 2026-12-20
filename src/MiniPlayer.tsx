import { useState, useRef } from "react";
import { motion, AnimatePresence } from "motion/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { EdgeSquishScroll } from "./components/ui/EdgeSquishScroll";
import type { MediaFile, PlaylistCollection } from "./types";
import { useVideoMiniExternalControls } from "./hooks/useVideoMiniExternalControls";
import { PlayerCenterFeedback } from "./components/player/PlayerCenterFeedback";
import { usePlayerCenterFeedback } from "./components/player/usePlayerCenterFeedback";
import { PlayerSkipFlash } from "./components/player/PlayerSkipFlash";
import { useSkipFlash } from "./components/player/useSkipFlash";
import { SponsorBlockSkipButton } from "./components/player/SponsorBlockSkipButton";
import { VideoEndScreen } from "./components/VideoEndScreen";
import { MiniCoverBackdrop } from "./components/mini-player/MiniCoverBackdrop";
import { MiniGhostOverlay } from "./components/mini-player/MiniGhostOverlay";
import { MiniTopStrip } from "./components/mini-player/MiniTopStrip";
import { MiniMediaSurface } from "./components/mini-player/MiniMediaSurface";
import { MiniLargePanel } from "./components/mini-player/MiniLargePanel";
import { MiniSmallPanel } from "./components/mini-player/MiniSmallPanel";
import { MiniCompactPanel } from "./components/mini-player/MiniCompactPanel";
import { MiniMicroPanel } from "./components/mini-player/MiniMicroPanel";
import { MiniLibraryBrowse } from "./components/mini-player/MiniLibraryBrowse";
import { MediaStripCard } from "./components/mini-player/MediaStripCard";
import { useMiniShell } from "./components/mini-player/useMiniShell";
import { useMiniLayout } from "./components/mini-player/useMiniLayout";
import { useMiniPlaybackCore } from "./components/mini-player/useMiniPlaybackCore";
import { useMiniSubtitles } from "./components/mini-player/useMiniSubtitles";
import { useMiniHandoff } from "./components/mini-player/useMiniHandoff";
import { useMiniVolume } from "./components/mini-player/useMiniVolume";
import { useMiniLibrary } from "./components/mini-player/useMiniLibrary";
import { useMiniEndScreen } from "./components/mini-player/useMiniEndScreen";
import { useMiniTrackNav } from "./components/mini-player/useMiniTrackNav";
import { useMiniDescription } from "./components/mini-player/useMiniDescription";
import { useMiniScrub } from "./components/mini-player/useMiniScrub";
import { useMiniSponsorBlock } from "./components/mini-player/useMiniSponsorBlock";
import { useMiniGhost } from "./components/mini-player/useMiniGhost";
import { useMiniHotkeys } from "./components/mini-player/useMiniHotkeys";
import { useMiniTimeUpdate } from "./components/mini-player/useMiniTimeUpdate";
import { useMiniVideoSurface } from "./components/mini-player/useMiniVideoSurface";
import { useMiniWindowChrome } from "./components/mini-player/useMiniWindowChrome";

export default function MiniPlayer() {
  const { settings, setSettings, defaultAccent, miniNavMode, setMiniNavMode } = useMiniShell();
  const layout = useMiniLayout();
  const {
    winSize, isCompactMode, isMicroMode, isTinyMode, isSmallMode, isLargeMode,
    isNarrow, isMini, sidebarShowsBack, isCursorVisible, isDragging, setIsDragging,
  } = layout;

  const [isPinned, setIsPinned] = useState(() => localStorage.getItem("miniplayer-pinned") === "true");
  /** Click-through overlay; never persisted, so every launch starts off. */
  const [ghostMode, setGhostMode] = useState(false);
  const ghostModeRef = useRef(false);
  ghostModeRef.current = ghostMode;
  const [isHovering, setIsHovering] = useState(false);
  const [isGalleryHovered, setIsGalleryHovered] = useState(false);
  const [isMediaSelectorOpen, setIsMediaSelectorOpen] = useState(false);
  const [isVolumeHovered, setIsVolumeHovered] = useState(false);
  const { feedback: centerFeedback, showFeedback: showCenterFeedback } = usePlayerCenterFeedback();
  const { flash: skipFlash, showSkip } = useSkipFlash();

  const core = useMiniPlaybackCore({ showCenterFeedback, showSkip });
  const { playingFile, coverArtSrc, playingAudioOnly, isPaused } = core;

  const subs = useMiniSubtitles({
    playingFile,
    mediaRef: core.mediaRef,
    videoSurfaceRef: core.videoSurfaceRef,
    isSmallMode,
    showCenterFeedback,
  });
  const { sendBackToMain } = useMiniHandoff(core, setMiniNavMode);
  const { handleWheel, changeVolume } = useMiniVolume(core, showCenterFeedback);
  const { videoLibraryEntries, stripEntries, audioPlaylistMini, videoPlaylistMini } = useMiniLibrary();
  const end = useMiniEndScreen(core, videoPlaylistMini);
  const nav = useMiniTrackNav({ core, end, audioPlaylistMini, videoPlaylistMini, setIsMediaSelectorOpen });
  const desc = useMiniDescription(playingFile?.path);
  const scrub = useMiniScrub(core, desc.descriptionText, subs.subtitleLayoutLimitRef);
  const sponsor = useMiniSponsorBlock({ core, settings, setSettings, isLargeMode, isSmallMode });
  const ghost = useMiniGhost({ core, settings, ghostMode, setGhostMode, ghostModeRef, isLargeMode, scrub });
  const { playerHotkeyHandlersRef } = useMiniHotkeys({
    core,
    settings,
    scrub,
    ghost,
    changeVolume,
    toggleSubtitles: subs.toggleSubtitles,
    scrubDuration: sponsor.scrubDuration,
    showCenterFeedback,
    ghostMode,
    setGhostMode,
    ghostModeRef,
  });
  const { handleTimeUpdate } = useMiniTimeUpdate(core, ghost.checkGhostChapterPause);
  const surface = useMiniVideoSurface({ core, isLargeMode, isSmallMode, winSize });
  const { handleMouseEnter, handleMouseLeave } = useMiniWindowChrome({
    playingFile,
    playingAudioOnly,
    coverArtSrc,
    defaultAccent,
    isSmallMode,
    ghostMode,
    ghostModeRef,
    isPinned,
    setIsHovering,
    setIsGalleryHovered,
    setIsMediaSelectorOpen,
    setShowSubtitleMenu: subs.setShowSubtitleMenu,
  });

  useVideoMiniExternalControls(playerHotkeyHandlersRef, core.mediaRef, playingFile, {
    canNext: Boolean(nav.queuedNext),
    onNext: nav.skipToNextTrack,
  });

  const controlsVisible =
    !ghostMode && !isSmallMode && ((isCursorVisible && isHovering) || isPaused || isGalleryHovered);

  const { endScreen, endDimOpacity } = end;
  const showGallery = isMediaSelectorOpen;

  return (
    <div
      className={`h-screen w-screen overflow-hidden select-none relative group/mini outline-none ring-0 transition-opacity duration-200 ${ghostMode ? '' : 'bg-[#121212] rounded-3xl shadow-2xl [clip-path:inset(0_round_1.5rem)]'} ${!isCursorVisible && !isPaused ? 'cursor-none' : ''} ${!controlsVisible ? 'controls-hidden' : ''}`}
      style={ghostMode ? { opacity: ghost.ghostOpacity } : undefined}
      data-music-mode={miniNavMode === "music" ? "true" : undefined}
      data-ghost={ghostMode ? "true" : undefined}
      onWheel={handleWheel}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >

      <MiniGhostOverlay
        core={core}
        ghost={ghost}
        chapters={scrub.chapters}
        ghostMode={ghostMode}
        ghostFrameInset={surface.ghostFrameInset}
      />

      <AnimatePresence>
        {sponsor.miniSbScrubBar && sponsor.sponsorBlock.skipPrompt && (
          <SponsorBlockSkipButton
            key={`${sponsor.sponsorBlock.skipPrompt.kind}:${sponsor.sponsorBlock.skipPrompt.category}`}
            prompt={sponsor.sponsorBlock.skipPrompt}
            onClick={sponsor.sponsorBlock.handleSkipPromptClick}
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
            onSelect={nav.handleEndScreenSelect}
            onCancelTimer={end.handleEndScreenCancelTimer}
            onPlayNow={nav.handleEndScreenPlayNow}
            onCardHoverChange={end.handleEndCardHoverChange}
            onHide={end.handleEndCardsHide}
          />
        )}
      </AnimatePresence>

      <PlayerCenterFeedback feedback={centerFeedback} compact={isCompactMode} />
      <PlayerSkipFlash flash={skipFlash} compact={!isLargeMode} />

      <MiniTopStrip
        playingFile={playingFile}
        playingAudioOnly={playingAudioOnly}
        isMicroMode={isMicroMode}
        isTinyMode={isTinyMode}
        isCompactMode={isCompactMode}
        isSmallMode={isSmallMode}
        ghostMode={ghostMode}
        setGhostMode={setGhostMode}
        ghost={ghost}
        isMediaSelectorOpen={isMediaSelectorOpen}
        setIsMediaSelectorOpen={setIsMediaSelectorOpen}
        isPinned={isPinned}
        setIsPinned={setIsPinned}
        sendBackToMain={sendBackToMain}
      />

      <motion.div
        animate={{ bottom: showGallery ? 112 : 0 }}
        transition={{ type: "spring", damping: 30, stiffness: 200 }}
        className={`absolute inset-0 z-10 pointer-events-none flex flex-col items-center justify-center ${ghostMode ? "" : miniNavMode === "music" ? "bg-[var(--music-bg)]" : "bg-black"}`}
      >
        {/* Cover art backdrop: audio-only and layouts where video is not shown (not large-mode video). */}
        <MiniCoverBackdrop
          playingFile={playingFile}
          coverArtSrc={coverArtSrc}
          playingAudioOnly={playingAudioOnly}
          isSmallMode={isSmallMode}
          isCompactMode={isCompactMode}
          isLargeMode={isLargeMode}
          isHovering={isHovering}
          isDragging={isDragging}
        />

        {playingFile ? (
          <>
            <MiniMediaSurface
              playingFile={playingFile}
              core={core}
              surface={surface}
              nav={nav}
              subs={subs}
              ghostMode={ghostMode}
              isLargeMode={isLargeMode}
              setIsGalleryHovered={setIsGalleryHovered}
              handleTimeUpdate={handleTimeUpdate}
              ghostPrevTimeRef={ghost.ghostPrevTimeRef}
              showCenterFeedback={showCenterFeedback}
            />

            <AnimatePresence mode="wait">
              {isLargeMode && (
                <MiniLargePanel
                  key="large"
                  core={core}
                  scrub={scrub}
                  sponsor={sponsor}
                  subs={subs}
                  desc={desc}
                  isMini={isMini}
                  isNarrow={isNarrow}
                  isSmallMode={isSmallMode}
                  ghostMode={ghostMode}
                  controlsVisible={controlsVisible}
                  setIsHovering={setIsHovering}
                  setIsGalleryHovered={setIsGalleryHovered}
                />
              )}

              {isSmallMode && (
                <MiniSmallPanel
                  key="small"
                  playingFile={playingFile}
                  core={core}
                  scrub={scrub}
                  sponsor={sponsor}
                  winWidth={winSize.width}
                />
              )}

              {isCompactMode && !isMicroMode && !isTinyMode && (
                <MiniCompactPanel
                  key="compact"
                  playingFile={playingFile}
                  core={core}
                  scrub={scrub}
                  nav={nav}
                  winWidth={winSize.width}
                  isHovering={isHovering}
                  isVolumeHovered={isVolumeHovered}
                  setIsVolumeHovered={setIsVolumeHovered}
                  sendBackToMain={sendBackToMain}
                />
              )}
              {(isMicroMode || isTinyMode) && (
                <MiniMicroPanel
                  key="micro"
                  playingFile={playingFile}
                  core={core}
                  nav={nav}
                  winWidth={winSize.width}
                  isTinyMode={isTinyMode}
                  isHovering={isHovering}
                  isDragging={isDragging}
                  setIsDragging={setIsDragging}
                  sidebarShowsBack={sidebarShowsBack}
                  isPinned={isPinned}
                  setIsPinned={setIsPinned}
                  sendBackToMain={sendBackToMain}
                />
              )}
            </AnimatePresence>
          </>
        ) : (
          <MiniLibraryBrowse
            videoLibraryEntries={videoLibraryEntries}
            onSelect={nav.handleSelectMedia}
          />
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
                  onSelect={nav.handleSelectMedia}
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
