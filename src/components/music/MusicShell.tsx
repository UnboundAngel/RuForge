import { useState, useCallback, useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { localImageSrc } from "@/lib/localImageSrc";
import { MusicTopBar } from "./MusicTopBar";
import { MusicExploreBottomBar } from "./MusicExploreBottomBar";
import { useMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";
import { AudioHeroStage } from "@/components/player/AudioHeroStage";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { bestCoverPath } from "@/mediaKind";
import { youtubeMusicSearchUrl } from "@/youtubeUrl";
import { MUSIC_EXPLORE_WEBVIEW_LABEL } from "@/explorerProfileScript";
import { cn } from "@/lib/utils";
import { MusicRightPanel, MusicRightPanelMini } from "./MusicRightPanel";
import { MusicTooltipLayer } from "@/components/ui/TooltipLayer";
import { MusicExpandedContextMenu } from "./MusicExpandedContextMenu";
import type { SponsorBlockSegment } from "@/sponsorBlock";
import { readMusicOnlySkip, writeMusicOnlySkip } from "./musicOnlySkipStorage";
import { readNavCollapsed, writeNavCollapsed } from "./musicPanelStorage";
import { PendingPlaylistAddsResolver } from "./useMusicOutsideRecommendations";
import { MusicPlaylistImport } from "./MusicPlaylistImport";
import { nativeSurfaceProps } from "@/lib/tooltipOverlayHost";
import { useNativeSurfaceCovered } from "@/lib/nativeSurfaceCover";
import { ExpandedOverlay } from "./shell/ExpandedOverlay";
import { MusicSponsorBlockSync } from "./shell/MusicSponsorBlockSync";
import { MusicDetailSwitch } from "./shell/MusicDetailSwitch";
import { MusicBottomDock } from "./shell/MusicBottomDock";
import { MusicShellLeftColumn } from "./shell/MusicShellLeftColumn";
import { useMusicExploreShellStateLog } from "./shell/musicExploreNav";
import { useMusicExploreEvents } from "./shell/useMusicExploreEvents";
import { useMusicExploreWebview } from "./shell/useMusicExploreWebview";
import { useExplorePanelUrl, useMusicExplorePanel } from "./shell/useMusicExplorePanel";
import { useHeroSkipDir, useMusicExpandedPlayer } from "./shell/useMusicExpandedPlayer";
import { useMusicRightPanel } from "./shell/useMusicRightPanel";
import { useMusicShellListenData } from "./shell/useMusicShellListenData";
import { useMusicShellHotkeys } from "./shell/useMusicShellHotkeys";
import { useMusicPlayHandlers } from "./shell/useMusicPlayHandlers";

const NO_SB_SEGMENTS: SponsorBlockSegment[] = [];

export function MusicShell({
  nativeSurfacesReady = true,
  nativeSurfacesCovered = false,
}: {
  nativeSurfacesReady?: boolean;
  /** App UI (Settings) sits over Music: hide the native webview without pausing it. */
  nativeSurfacesCovered?: boolean;
}) {
  const activeView = useRuforgeStore((s) => s.musicView);
  const setMusicView = useRuforgeStore((s) => s.setMusicView);
  const cycleNavMode = useRuforgeStore((s) => s.cycleNavMode);
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const isMuted = useRuforgeStore((s) => s.isMuted);
  const ensureGalleryOnViewMount = useRuforgeStore((s) => s.ensureGalleryOnViewMount);
  const folderAudioPlaylist = useRuforgeStore((s) => s.folderAudioPlaylist);
  const playback = useMainAudioPlayback();
  const pageUiCoversSurface = useNativeSurfaceCovered();
  const [navCollapsed, setNavCollapsed] = useState(readNavCollapsed);
  const [musicOnlySkip, setMusicOnlySkipState] = useState(() => readMusicOnlySkip());
  const [sbSegments, setSbSegments] = useState<SponsorBlockSegment[]>(NO_SB_SEGMENTS);

  const toggleMusicOnlySkip = useCallback(() => {
    setMusicOnlySkipState((prev) => {
      writeMusicOnlySkip(!prev);
      return !prev;
    });
  }, []);

  const {
    playerExpanded,
    setPlayerExpanded,
    lyricsOpen,
    setLyricsOpen,
    lyricsAvailable,
    setLyricsAvailable,
    expandedMenu,
    setExpandedMenu,
    handleToggleExpand,
    handleToggleLyrics,
  } = useMusicExpandedPlayer(musicDetail, playingFile?.path);
  const { handlePlayFile, handlePlayQueueRow, handlePlayHistoryRow } = useMusicPlayHandlers();
  const { historyEntries, activeTrackMeta, activeTrackStats } = useMusicShellListenData(
    musicDetail?.kind === "song" ? musicDetail.path : null,
    playingFile?.path ?? null,
  );
  const { rightPanelOpen, rightPanelTab, rightPanelMiniHintKey, openRightPanel, closeRightPanel } =
    useMusicRightPanel(playerExpanded, playingFile?.path ?? null);

  const showExploreStrip = activeView === "explore" && !musicDetail && !playerExpanded;
  // The bell or radial menu drawn in the page (Linux) only covers Music while Music is on screen.
  const surfacesCovered = nativeSurfacesCovered || (pageUiCoversSurface && nativeSurfacesReady);
  const exploreWebviewActive = showExploreStrip && nativeSurfacesReady && !surfacesCovered;
  const { assignWebviewHostRef, resyncExploreWebview, handleReloadExplore, navigateExplore } =
    useMusicExploreWebview(exploreWebviewActive, activeView, surfacesCovered);
  const panel = useMusicExplorePanel(activeView, resyncExploreWebview, setNavCollapsed, setMusicView);
  const { panelOpen, panelMode, pasteUrl, hasActiveDownloadJobs, downloadCelebrating } = panel;
  const { currentMusicExploreUrl, musicExplorePageContext } = useMusicExploreEvents(
    panel.setDockMinimized,
    panel.setDockPanelSession,
  );
  const { explorePanelUrl, webviewHarvestUrls } = useExplorePanelUrl(
    panel.showExplorePanel,
    pasteUrl,
    musicExplorePageContext,
    currentMusicExploreUrl,
  );
  useMusicExploreShellStateLog({
    activeView,
    exploreWebviewActive,
    showExploreStrip,
    musicDetail,
    playerExpanded,
    currentUrl: currentMusicExploreUrl,
    pageContext: musicExplorePageContext,
  });

  useEffect(() => {
    if (!exploreWebviewActive) return;
    resyncExploreWebview();
  }, [musicDetail, playerExpanded, panelOpen, panelMode, navCollapsed, exploreWebviewActive, resyncExploreWebview]);

  const showMusicStorageStrip =
    !playingFile
    && !showExploreStrip
    && !playerExpanded
    && !hasActiveDownloadJobs
    && downloadCelebrating == null;

  useEffect(() => {
    void ensureGalleryOnViewMount();
  }, [ensureGalleryOnViewMount]);

  useEffect(() => {
    writeNavCollapsed(navCollapsed);
  }, [navCollapsed]);

  const handleSearchYoutubeMusic = useCallback(
    (query: string) => {
      const url = youtubeMusicSearchUrl(query);
      if (!url) return;
      navigateExplore(url, () => setMusicView("explore"));
    },
    [setMusicView, navigateExplore],
  );

  const coverPath = playingFile ? bestCoverPath(playingFile) : null;
  const coverSrc = coverPath ? localImageSrc(coverPath) : null;
  const trackTitle = playingFile?.name ?? "";
  const trackArtist =
    playingFile?.artist
    ?? playingFile?.albumArtist
    ?? (playingFile?.name.includes(" - ") ? playingFile.name.split(" - ")[0].trim() : "")
    ?? "";
  const chapters = playingFile?.chapters ?? null;
  const hasChaptersForPanel = !!(chapters && chapters.length >= 2);
  const hasSbSegmentsForPanel = sbSegments.some((s) => s.actionType === "skip");
  const showSegmentsTab = hasChaptersForPanel || hasSbSegmentsForPanel;
  const shellBlack = playerExpanded;

  const heroSkipDir = useHeroSkipDir(playerExpanded, playingFile?.path ?? "");

  const panelRadius = "var(--music-panel-radius)";
  useMusicShellHotkeys(setNavCollapsed, resyncExploreWebview);

  return (
    <div
      className="relative flex flex-col flex-1 min-w-0 min-h-0 pt-[calc(var(--rf-titlebar-h)-var(--music-shell-gap,8px))] overflow-hidden"
      data-music-player-expanded={shellBlack ? "true" : undefined}
      style={{
        background: shellBlack ? "#000000" : "var(--music-shell-chrome)",
        color: "var(--music-text-primary)",
      }}
      >
      <PendingPlaylistAddsResolver />
      <MusicPlaylistImport />
      <MusicSponsorBlockSync musicOnlySkip={musicOnlySkip} onSegments={setSbSegments} />
      <MusicTopBar
        activeView={activeView}
        captureScreenLabel={`music-${activeView}`}
        onSelect={setMusicView}
        onSearchYoutubeMusic={handleSearchYoutubeMusic}
        recentPlays={historyEntries}
        onPlayFile={handlePlayFile}
      />
      <div
        className="relative z-[3] flex flex-col flex-1 min-h-0 min-w-0 overflow-hidden"
        style={{
          paddingTop: "var(--music-shell-gap)",
          paddingBottom: "var(--music-shell-gap)",
          paddingLeft: "var(--music-shell-gap)",
          paddingRight: "var(--music-shell-gap)",
        }}
      >
        {/* Main row: sidebar + content + right panel as separate floating islands. */}
        <div
          className="flex flex-1 min-h-0 min-w-0 basis-0 overflow-hidden"
          style={{ gap: "var(--music-shell-gap)" }}
        >
          <MusicShellLeftColumn
            activeView={activeView}
            onSelectView={setMusicView}
            shellBlack={shellBlack}
            navCollapsed={navCollapsed}
            onToggleCollapse={() => {
              setNavCollapsed((c) => !c);
              resyncExploreWebview();
            }}
            onBack={cycleNavMode}
            panel={panel}
            explorePanelUrl={explorePanelUrl}
            pageContext={musicExplorePageContext}
            webviewHarvestUrls={webviewHarvestUrls}
          />

          {/* Center island: main panel + Explore boot bar (bottom row aligns with Back on the left). */}
          <div
            className="relative flex flex-col flex-1 min-w-0 min-h-0 basis-0 overflow-hidden"
            style={{
              background: playerExpanded ? "transparent" : "var(--music-surface)",
              borderRadius: panelRadius,
            }}
          >
            <div
              className={cn(
                "relative flex-1 min-h-0 basis-0 overflow-hidden min-w-0",
                !playerExpanded && activeView !== "explore" && activeView !== "home" && "rf-scrollbar overflow-y-auto",
              )}
            >
              <div ref={assignWebviewHostRef} className="absolute inset-0 z-0" {...nativeSurfaceProps(MUSIC_EXPLORE_WEBVIEW_LABEL)} />
              <div className="relative z-[1] min-h-0 min-w-0 h-full w-full overflow-hidden">
                {/*
                  Box-less scope for the hero's per-frame --hero-energy var: it reaches both hero
                  layers but not the page views, which are still mounted while the player fades.
                */}
                <div className="contents" data-audio-hero-scope="">
                <AnimatePresence>
                  {playerExpanded && playingFile && (
                    <motion.div
                      key="expanded-bg"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      className="absolute inset-0 z-[1] pointer-events-none overflow-hidden"
                      style={{ borderRadius: panelRadius }}
                    >
                      <AudioHeroStage
                        coverSrc={coverSrc}
                        audioEl={playback.audioEl}
                        connectKey={playingFile.path}
                        skipDir={heroSkipDir}
                        isPaused={playback.paused}
                        isMuted={isMuted}
                        layer="background"
                      />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/*
                  The expanded player sits in its own presence group so it never waits on a page
                  view's exit; sharing the views' mode="wait" group could leave it unmounted.
                */}
                <AnimatePresence>
                  {playerExpanded && (
                    <motion.div
                      key="expanded"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.2 }}
                      className="absolute inset-0 z-[2]"
                    >
                      <ExpandedOverlay
                        coverSrc={coverSrc}
                        audioEl={playback.audioEl}
                        isPaused={playback.paused}
                        isMuted={isMuted}
                        skipDir={heroSkipDir}
                        lyricsOpen={lyricsOpen}
                        onSeek={playback.seek}
                        onTogglePlay={playback.togglePlay}
                        onLyricsAvailabilityChange={setLyricsAvailable}
                        onContextMenu={(e) => {
                          if (!playingFile) return;
                          setExpandedMenu({ x: e.clientX, y: e.clientY });
                        }}
                      />
                    </motion.div>
                  )}
                </AnimatePresence>
                </div>

                <MusicDetailSwitch
                  playerExpanded={playerExpanded}
                  activeView={activeView}
                  onPlayFile={handlePlayFile}
                  onSearchYoutubeMusic={handleSearchYoutubeMusic}
                  historyEntries={historyEntries}
                  activeTrackMeta={activeTrackMeta}
                  activeTrackStats={activeTrackStats}
                  rightPanelOpen={rightPanelOpen}
                />
              </div>
            </div>
            {showExploreStrip && (
              <MusicExploreBottomBar
                shellBlack={shellBlack}
                currentUrl={currentMusicExploreUrl}
                pageContext={musicExplorePageContext}
                pasteMode={panelMode === "paste"}
                onPickTracks={panel.pickTracks}
                onActivatePaste={panel.activatePaste}
                onDeactivatePaste={panel.deactivatePaste}
                onPasteUrlReady={panel.handlePasteUrlReady}
                onReload={() => void handleReloadExplore()}
              />
            )}
            {!rightPanelOpen && (
              <MusicRightPanelMini
                activeTab={rightPanelTab}
                onTabChange={openRightPanel}
                showSegmentsTab={showSegmentsTab}
                showNowPlaying={!!playingFile}
                hintKey={rightPanelMiniHintKey}
              />
            )}
          </div>

          <MusicRightPanel
            open={rightPanelOpen}
            onClose={closeRightPanel}
            activeTab={rightPanelTab}
            onTabChange={openRightPanel}
            shellFrame={shellBlack}
            cancelFlexGap
            playingFile={playingFile}
            coverSrc={coverSrc}
            trackTitle={trackTitle}
            trackArtist={trackArtist}
            audioEl={playback.audioEl}
            duration={playback.duration}
            effectivePlaylist={playback.effectivePlaylist}
            playlistIndex={playback.playlistIndex}
            manualQueue={playback.manualQueue}
            folderAudioPlaylist={folderAudioPlaylist}
            onSeek={playback.seek}
            onPlay={handlePlayQueueRow}
            onPlayHistory={handlePlayHistoryRow}
            historyEntries={historyEntries}
            chapters={chapters}
            sbSegments={sbSegments}
            musicOnlySkip={musicOnlySkip}
            onToggleMusicOnlySkip={toggleMusicOnlySkip}
            onToggleExpand={handleToggleExpand}
          />
        </div>
      </div>

      <MusicBottomDock
        showMusicStorageStrip={showMusicStorageStrip}
        playerExpanded={playerExpanded}
        lyricsOpen={lyricsOpen}
        lyricsAvailable={lyricsAvailable}
        rightPanelOpen={rightPanelOpen}
        rightPanelTab={rightPanelTab}
        onToggleExpand={handleToggleExpand}
        onToggleLyrics={handleToggleLyrics}
        openRightPanel={openRightPanel}
        closeRightPanel={closeRightPanel}
      />

      <MusicTooltipLayer />
      <MusicExpandedContextMenu
        menu={expandedMenu}
        file={playingFile}
        paused={playback.paused}
        hasPrevInQueue={playback.hasPrevInQueue}
        hasNextInQueue={playback.hasNextInQueue}
        onClose={() => setExpandedMenu(null)}
        onTogglePlay={playback.togglePlay}
        onSkipPrev={playback.skipPrev}
        onSkipNext={playback.skipNext}
        onOpenQueue={() => openRightPanel("queue")}
        onCollapse={() => {
          setLyricsOpen(false);
          setPlayerExpanded(false);
        }}
      />
    </div>
  );
}
