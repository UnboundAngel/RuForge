import { useState, useRef, useCallback, forwardRef, useMemo } from "react";
import { motion, AnimatePresence } from "motion/react";
import { DescriptionText } from "./player/DescriptionText";
import { useVideoDescription } from "@/hooks/useVideoDescription";
import type { PlayerSidePanelTab } from "./player/comments/CommentsPanel";
import type { MediaFile } from "../types";
import { PlayerCenterFeedback } from "./player/PlayerCenterFeedback";
import { usePlayerCenterFeedback } from "./player/usePlayerCenterFeedback";
import { readPlaybackSpeed, writePlaybackSpeed } from "../playbackSpeedStorage";
import { VideoEndScreen } from "./VideoEndScreen";
import { isInVideoPlaylist } from "../lib/playlistPlayback";
import { useLibrarySortedMedia } from "./player/useLibrarySortedMedia";
import { cookieContextFromSettings } from "@/downloadQueue";
import { useRuforgeStore } from "../store/ruforgeStore";
import { SponsorBlockSkipButton } from "./player/SponsorBlockSkipButton";
import { MainPlaybackProvider } from "../context/MainPlaybackContext";
import { SlidingCommentsDrawer } from "./player/comments/SlidingCommentsDrawer";
import { useVideoComments } from "./player/comments/useVideoComments";
import { NextUpPanel } from "./player/nextUp/NextUpPanel";
import { sortNextUpItems } from "./player/nextUp/nextUpOrder";
import { useExclusiveSidePanels } from "./player/sidePanel/useExclusiveSidePanels";
import { useNextUpSort } from "./player/nextUp/useNextUpSort";
import { PlayerSkipFlash } from "./player/PlayerSkipFlash";
import { useSkipFlash } from "./player/useSkipFlash";
import { useFreezeFrameZoom } from "../hooks/useFreezeFrameZoom";
import { FreezeZoomPill } from "./player/FreezeZoomPill";
import { ControlsBar } from "./player-view/ControlsBar";
import { PlayerMedia } from "./player-view/PlayerMedia";
import { ScrubberBar } from "./player-view/ScrubberBar";
import { SpeedHoldIndicator } from "./player-view/SpeedHoldIndicator";
import { TopChrome } from "./player-view/TopChrome";
import { useAudioDelegation } from "./player-view/useAudioDelegation";
import { useControlsAutoHide } from "./player-view/useControlsAutoHide";
import { useHoldSpeed } from "./player-view/useHoldSpeed";
import { useLocalMediaExtras } from "./player-view/useLocalMediaExtras";
import { useMainPlaybackValue } from "./player-view/useMainPlaybackValue";
import { usePlaybackEnded } from "./player-view/usePlaybackEnded";
import { usePlayerChapters } from "./player-view/usePlayerChapters";
import { usePlayerCore } from "./player-view/usePlayerCore";
import { usePlayerEndScreen } from "./player-view/usePlayerEndScreen";
import { usePlayerHotkeys } from "./player-view/usePlayerHotkeys";
import { usePlayerMediaEvents } from "./player-view/usePlayerMediaEvents";
import { usePlayerScrub } from "./player-view/usePlayerScrub";
import { usePlayerSponsorBlock } from "./player-view/usePlayerSponsorBlock";
import { usePlayerSubtitles } from "./player-view/usePlayerSubtitles";
import { usePlayerTransport } from "./player-view/usePlayerTransport";
import { useScrubberGeometry } from "./player-view/useScrubberGeometry";
import { useSectionLoop } from "./player-view/useSectionLoop";
import { useSidePanelMotion } from "./player-view/useSidePanelMotion";
import { useVideoBackdrop } from "./player-view/useVideoBackdrop";

interface PlayerViewProps {
  onSubtitleToggle?: (enabled: boolean) => void;
  onBack: () => void;
}

export type PlayerViewHandle = {
  getCurrentTime: () => number;
  getIsPaused: () => boolean;
};

/** Session memory for the side panel tab; the edge-hold gesture opens it without picking one. */
let lastSidePanelTab: PlayerSidePanelTab = "comments";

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
  const setPlayingFile = useRuforgeStore((s) => s.setPlayingFile);
  const settings = useRuforgeStore((s) => s.settings);

  const core = usePlayerCore(file, ref);
  const { audioOnly, audioDelegated, hostAudio, bridgeActive, progress, duration, currentTime, buffered, isPaused } = core;
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomViewportRef = useRef<HTMLDivElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);

  const [isVolumeDragging, setIsVolumeDragging] = useState(false);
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
  const [sidePanelTab, setSidePanelTabState] = useState<PlayerSidePanelTab>(() => lastSidePanelTab);
  const setSidePanelTab = useCallback((tab: PlayerSidePanelTab) => {
    lastSidePanelTab = tab;
    setSidePanelTabState(tab);
  }, []);
  const { text: descriptionText, loading: descriptionLoading, viewCount: descriptionViews, uploadDate: descriptionDate } = useVideoDescription(file.path);
  const [showPlayerMoreMenu, setShowPlayerMoreMenu] = useState(false);
  const [showChapterMap, setShowChapterMap] = useState(false);
  const { feedback: centerFeedback, showFeedback: showCenterFeedback } =
    usePlayerCenterFeedback();
  const { flash: skipFlash, showSkip } = useSkipFlash();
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
  const { sidePanelInset, commentsVideoScale, commentsVideoTranslateX, handleCommentsPanelX, handleNextUpPanelX } = useSidePanelMotion();

  const backdrop = useVideoBackdrop(core);
  const { heatmap, mostReplayed, fetchedChapters } = useLocalMediaExtras(file.path, audioOnly);
  const subs = usePlayerSubtitles(core, { scrubberRef, containerRef }, onSubtitleToggle, showCenterFeedback);
  const scrubDuration =
    isFinite(duration) && duration > 0
      ? duration
      : file.duration > 0
        ? file.duration
        : 0;
  const { sectionLoop, setSectionLoop, sectionLoopRef, cycleSectionLoop } = useSectionLoop(core, scrubDuration);
  const chapterState = usePlayerChapters(core, fetchedChapters, descriptionText);
  const { chapters, activeChapter } = chapterState;
  const scrub = usePlayerScrub(core, scrubberRef, chapters);
  const { isScrubbing, seekToTimeSeconds } = scrub;
  const { showControls, setShowControls, resetControlsTimer } = useControlsAutoHide(isPaused, {
    isScrubbing,
    isVolumeDragging,
    showPlayerMoreMenu,
    showChapterMap,
  });
  const end = usePlayerEndScreen(core, {
    folderAudioPlaylist,
    inVideoPlaylist,
    videoLibrarySorted,
    loopMode,
    volume,
    isMuted,
    setCommentsPanelOpen,
    onBack,
  });
  const audio = useAudioDelegation(core, folderAudioPlaylist, setPlaybackSpeedState);
  const hold = useHoldSpeed(core, containerRef, playbackSpeed, setPlaybackSpeed);
  const transport = usePlayerTransport(core, {
    containerRef,
    volume,
    isMuted,
    loopMode,
    playbackSpeed,
    endFadeGainRef: end.endFadeGainRef,
    blockClickRef: hold.blockClickRef,
    scrubGenerationRef: scrub.scrubGenerationRef,
    applyVolumeToMedia: end.applyVolumeToMedia,
    applyScrubPosition: scrub.applyScrubPosition,
    showCenterFeedback,
    showSkip,
  });
  const { togglePlay, toggleFullscreen } = transport;
  const mediaEvents = usePlayerMediaEvents(core, {
    isUserSeekingRef: scrub.isUserSeekingRef,
    lastPlaybackPersistRef: scrub.lastPlaybackPersistRef,
    endFadeGainRef: end.endFadeGainRef,
    playbackSpeed,
    volume,
    isMuted,
  });
  const handlePlaybackEnded = usePlaybackEnded(core, end, {
    loopMode,
    inVideoPlaylist,
    folderAudioPlaylist,
    audioLibrarySorted,
    videoLibrarySorted,
    sectionLoopRef,
    setShowControls,
  });
  const sponsorBlock = usePlayerSponsorBlock(core, seekToTimeSeconds);
  const geo = useScrubberGeometry(core, scrubberRef, chapters, scrubDuration, isScrubbing);
  const { jumpPrevChapter, jumpNextChapter } = usePlayerHotkeys(core, {
    folderAudioPlaylist,
    volume,
    playbackSpeed,
    chapters,
    activeChapterIndex: activeChapter?.index,
    scrubDuration,
    seekToTimeSeconds,
    togglePlay,
    skip: transport.skip,
    changeVolume: transport.changeVolume,
    toggleMute: transport.toggleMute,
    toggleFullscreen,
    toggleSubtitles: subs.toggleSubtitles,
    setPlaybackSpeed,
  });
  const freezeZoom = useFreezeFrameZoom({
    viewportRef: zoomViewportRef,
    mediaRef: core.mediaRef,
    enabled: !audioOnly && isPaused,
  });
  const mainPlaybackValue = useMainPlaybackValue(core, {
    togglePlay,
    seekToTimeSeconds,
    beginScrubBridge: scrub.beginScrubBridge,
    releaseScrubBridge: scrub.releaseScrubBridge,
  });

  /** Opens the drawer on the last-used tab; the tabs inside it switch between description and comments. */
  const toggleCommentsPanel = useCallback(() => {
    setCommentsPanelOpen(!commentsPanelOpen);
  }, [commentsPanelOpen, setCommentsPanelOpen]);

  const playedBarPercent = scrub.scrubDragPercent !== null ? scrub.scrubDragPercent : progress;
  const coverArtSrc = file.thumbnailPath ?? file.ruforgePosterPath;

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
      <PlayerMedia
        core={core}
        transport={transport}
        hold={hold}
        subs={subs}
        audio={audio}
        backdrop={backdrop}
        freezeZoom={freezeZoom}
        zoomViewportRef={zoomViewportRef}
        commentsVideoScale={commentsVideoScale}
        commentsVideoTranslateX={commentsVideoTranslateX}
        coverArtSrc={coverArtSrc}
        volume={volume}
        isMuted={isMuted}
        loopMode={loopMode}
        events={{ ...mediaEvents, handleSeeked: scrub.handleSeeked, handlePlaybackEnded }}
      />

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

      {!audioOnly && end.endDimOpacity > 0 && (
        <div
          className="absolute inset-0 z-[53] pointer-events-none bg-black transition-opacity duration-150"
          style={{ opacity: end.endDimOpacity }}
          aria-hidden
        />
      )}

      <AnimatePresence>
        {end.endScreen && (
          <VideoEndScreen
            key={`video-end-screen-${end.endScreen.phase}`}
            phase={end.endScreen.phase}
            suggestions={end.endScreen.suggestions}
            autoplayArmed={end.endScreen.autoplayArmed}
            creator={end.endScreenCreator}
            onOpenCreator={end.handleEndScreenOpenCreator}
            onSelect={end.handleEndScreenSelect}
            onCancelTimer={end.handleEndScreenCancelTimer}
            onPlayNow={end.handleEndScreenPlayNow}
            onLoopPlaylist={end.atPlaylistEnd ? end.handleEndScreenLoopPlaylist : undefined}
            onCardHoverChange={end.handleEndCardHoverChange}
            onHide={end.handleEndCardsHide}
          />
        )}
      </AnimatePresence>

      <SpeedHoldIndicator side={hold.isPressing} />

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

      <TopChrome
        show={showControls}
        sidePanelInset={sidePanelInset}
        onBack={onBack}
        name={file.name}
        chapterTitle={activeChapter ? activeChapter.chapter.title : sponsorBlock.sbChapterLabel}
        audioOnly={audioOnly}
        playbackSpeed={playbackSpeed}
      />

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
            <ScrubberBar
              geo={geo}
              isScrubbing={isScrubbing}
              onMouseDown={scrub.handleScrubMouseDown}
              heatmap={heatmap}
              mostReplayed={mostReplayed}
              scrubDuration={scrubDuration}
              playedBarPercent={playedBarPercent}
              chapters={chapters}
              duration={duration}
              fileDuration={file.duration}
              currentTime={currentTime}
              buffered={buffered}
              sponsorBlockEnabled={settings.sponsorBlockEnabled}
              scrubOverlay={sponsorBlock.scrubOverlay}
              sectionLoop={sectionLoop}
              onSectionLoopChange={setSectionLoop}
            />
            <ControlsBar
              core={core}
              transport={transport}
              subs={subs}
              sponsorBlock={sponsorBlock}
              chapterNav={{ ...chapterState, jumpPrevChapter, jumpNextChapter, seekToTimeSeconds }}
              scrubberThumbs={geo.scrubberThumbs}
              scrubDuration={scrubDuration}
              sectionLoop={sectionLoop}
              cycleSectionLoop={cycleSectionLoop}
              volume={volume}
              isMuted={isMuted}
              loopMode={loopMode}
              isVolumeDragging={isVolumeDragging}
              onVolumeDragChange={setIsVolumeDragging}
              playbackSpeed={playbackSpeed}
              setPlaybackSpeed={setPlaybackSpeed}
              showSpeedMenu={showSpeedMenu}
              setShowSpeedMenu={setShowSpeedMenu}
              showPlayerMoreMenu={showPlayerMoreMenu}
              setShowPlayerMoreMenu={setShowPlayerMoreMenu}
              showChapterMap={showChapterMap}
              setShowChapterMap={setShowChapterMap}
              showPlaylist={showPlaylist}
              setShowPlaylist={setShowPlaylist}
              commentsActive={commentsPanelOpen}
              toggleCommentsPanel={toggleCommentsPanel}
              folderAudioPlaylist={folderAudioPlaylist}
            />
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
