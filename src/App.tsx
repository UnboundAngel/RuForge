import { Activity, useState, useEffect, useRef, useCallback } from "react";
import { AppTooltipLayer } from "@/components/ui/TooltipLayer";
import { FindBarHost } from "@/components/FindBar";
import { GlanceHost } from "@games";
import { motion, AnimatePresence } from "motion/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useBackendStoreHydrate } from "./hooks/useBackendStoreHydrate";
import { UpdaterFullWindowUpdate } from "./components/UpdaterLayers";
import { WhatsNewDialog } from "./components/whats-new/WhatsNewDialog";
import { useWhatsNewGate } from "./components/whats-new/useWhatsNewGate";
import { useToolsInstall } from "./hooks/useToolsInstall";
import { useCodecPack } from "./hooks/useCodecPack";
import { CodecPackSheet } from "./components/settings/CodecPackSheet";
import { useGithubStarAsk } from "./components/tips/useGithubStarAsk";
import { isAudioOnlyPath } from "./mediaKind";
import { NotificationCenterPopover } from "./components/notifications/NotificationCenterPopover";
import { ExplorerTitlebarNav } from "./components/ExplorerTitlebarNav";
import { DownloaderOverlay } from "./components/downloader/DownloaderOverlay";
import type { PlayerViewHandle } from "./components/PlayerView";
import { SettingsView } from "./components/SettingsView";
import { RecentlyDeletedModal } from "./components/RecentlyDeletedModal";
import { AppDialogHosts } from "./components/AppDialogHosts";
import { RfScrollbarHost } from "./components/ui/RfScrollbarHost";
import { storageBlocksNewDownloads as storageBlocksNewDownloadsFor } from "./lib/storageBlocks";
import { MusicShell } from "./components/music/MusicShell";
import { AppToastHost } from "./components/notifications/AppToastHost";
import { OnboardingFlow } from "./components/onboarding/OnboardingFlow";
import { WelcomeScreen } from "./components/welcome/WelcomeScreen";
import { StarFlight } from "./components/tips/StarFlight";
import { useWelcomeStore } from "./components/welcome/welcomeStore";
import { WelcomeCornerQuest } from "./components/welcome/WelcomeCornerQuest";
import { StarterUnlockToast } from "./components/achievements/StarterUnlockToast";
import { useStarterBoot } from "./components/starter/useStarterProgressWatch";
import { ActivityIsland } from "./components/island/ActivityIsland";
import { WindowResizeEdges } from "./components/window/WindowResizeEdges";
import { MainPlaybackHost } from "./playback/MainPlaybackHost";
import { AppSidebarRail } from "./components/navigation/AppSidebarRail";
import { ExplorerBottomBar } from "./components/navigation/ExplorerBottomBar";
import { DevCaptureChromeProvider } from "./components/dev-captures/DevCaptureChromeProvider";
import { CrashRecoveryScreen } from "./components/crash-recovery/CrashRecoveryScreen";
import { CRASH_RECOVERY_PREVIEW_SAMPLES } from "./components/crash-recovery/crashRecoveryPreviewSamples";
import { CrashRecoveryPreviewContext } from "./lib/crashRecoveryPreview";
import { RadialNavOverlay } from "./components/navigation/RadialNavOverlay";
import { nativeSurfaceProps } from "./lib/tooltipOverlayHost";
import { SIDEBAR_RAIL_W } from "./lib/sidebarLayout";
import { useAutoHideChrome } from "./lib/useAutoHideChrome";
import { useAltRadialNav } from "./hooks/useAltRadialNav";
import { DesktopIslandOverlayDriver } from "./hooks/DesktopIslandOverlayDriver";
import { notifyOnboardingModeSwap } from "./lib/onboardingRadialBridge";
import { useRuforgeStore } from "./store/ruforgeStore";
import { explorerSurfaceLabel } from "./explorerWebviewLifecycle";
import { useMainWindowMaximized } from "./hooks/useMainWindowMaximized";
import { useMainWindowTransparentFrame } from "./hooks/useMainWindowTransparentFrame";
import { WindowControls } from "./components/WindowControls";
import { BackgroundVideoPlayer } from "./app/BackgroundVideoPlayer";
import { GalleryTabStrip } from "./app/GalleryTabStrip";
import { GallerySearchBulge } from "./app/GallerySearchBulge";
import { MainTabPages } from "./app/MainTabPages";
import { TitlebarDragRegion } from "./app/TitlebarDragRegion";
import { initialMiniKind, miniKindFromWindowLabel } from "./app/miniKind";
import { miniWindowRoot } from "./app/miniWindowRoot";
import { useAppEventListeners } from "./app/useAppEventListeners";
import { useAppHotkeys } from "./app/useAppHotkeys";
import { useRemotePageScripts } from "./app/useRemotePageScripts";
import { useAppSettingsSync } from "./app/useAppSettingsSync";
import { useAppUpdater } from "./app/useAppUpdater";
import { useDownloadIpc } from "./app/useDownloadIpc";
import { useExplorerProfileEvents } from "./app/useExplorerProfileEvents";
import { useExplorerWebview } from "./app/useExplorerWebview";
import { useExportUsbTitlebar } from "./app/useExportUsbTitlebar";
import { useFolderAudioNeighbors } from "./app/useFolderAudioNeighbors";
import { useGalleryStripTabs } from "./app/useGalleryStripTabs";
import { useMainUrlDrop } from "./app/useMainUrlDrop";
import { useMainWindowServices } from "./app/useMainWindowServices";
import { useNavShells } from "./app/useNavShells";
import { useWindowHandoffs } from "./app/useWindowHandoffs";

function App() {
  const activeTab = useRuforgeStore((s) => s.activeTab);
  const setActiveTab = useRuforgeStore((s) => s.setActiveTab);
  const navMode = useRuforgeStore((s) => s.navMode);
  const cycleNavMode = useRuforgeStore((s) => s.cycleNavMode);
  const { navSurfacesReady, musicShellMounted, defaultShellMounted, shellMotion, shellActivity } =
    useNavShells(navMode);
  const saveToInternal = useRuforgeStore((s) => s.saveToInternal);
  const internalVault = useRuforgeStore((s) => s.internalVault);
  const settings = useRuforgeStore((s) => s.settings);
  const settingsOpen = useRuforgeStore((s) => s.settingsOpen);
  const openSettings = useRuforgeStore((s) => s.openSettings);
  const closeSettings = useRuforgeStore((s) => s.closeSettings);
  const downloaderOpen = useRuforgeStore((s) => s.downloaderOpen);
  const openDownloader = useRuforgeStore((s) => s.openDownloader);
  const closeDownloader = useRuforgeStore((s) => s.closeDownloader);
  const playingFile = useRuforgeStore((s) => s.playingFile);
  const selectedPlaylist = useRuforgeStore((s) => s.selectedPlaylist);
  const [miniKind, setMiniKind] = useState<"video" | "music" | null>(initialMiniKind);
  const isMainMaximized = useMainWindowMaximized();
  useMainWindowTransparentFrame(isMainMaximized);
  const isSearchExpanded = useRuforgeStore((s) => s.isSearchExpanded);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [recentlyDeletedOpen, setRecentlyDeletedOpen] = useState(false);
  const mainContentRef = useRef<HTMLElement>(null);
  const sidebarChromeLeft = SIDEBAR_RAIL_W;
  const backgroundVideoFile =
    playingFile && !isAudioOnlyPath(playingFile.path) ? playingFile : null;
  const videoPlayerShellVisible =
    Boolean(backgroundVideoFile) && navMode !== "music" && activeTab === "player";
  const clearPlayerDock = navMode === "music" || videoPlayerShellVisible;
  const chromeHidden = useAutoHideChrome(
    settings.autoHideChromeWhilePlaying === true &&
      videoPlayerShellVisible &&
      !settingsOpen &&
      !downloaderOpen,
  );
  const { gamesStrip, closeGamePage, stripTabs, hasPageStrip } = useGalleryStripTabs(
    miniKind === null,
    activeTab,
  );
  const { handleExportUsbTitlebar, hasRemovableDrive } = useExportUsbTitlebar();
  const { assignMainScrollAndUrlDropRef, isMainUrlDropHover } = useMainUrlDrop(mainContentRef);

  const playerViewRef = useRef<PlayerViewHandle>(null);
  const storageStats = useRuforgeStore((s) => s.storageStats);
  const storageBlocksNewDownloads = storageBlocksNewDownloadsFor({ saveToInternal, storageStats, settings });

  const {
    updaterPhase,
    updaterVersion,
    updaterDownloaded,
    updaterContentLength,
    updaterInstallError,
    postInstall,
    postInstallShown,
    setPostInstall,
    performUpdateCheckRef,
    handleInstallRestart,
    dismissFailedUpdate,
  } = useAppUpdater();
  const {
    onboardingOpen,
    setOnboardingOpen,
    onboardingNonce,
    crashRecoveryPreview,
    setCrashRecoveryPreview,
  } = useAppEventListeners({ postInstall, setPostInstall, performUpdateCheckRef });

  const { blocking: shellBlocked, setFolded: setWhatsNewFolded } = useWhatsNewGate(postInstall != null);
  const welcomeOpen = useWelcomeStore((s) => s.open);

  useStarterBoot(miniKind === null);
  useToolsInstall();
  useCodecPack();
  useGithubStarAsk(postInstall != null || welcomeOpen);
  useBackendStoreHydrate();
  useAppSettingsSync(activeTab, downloaderOpen, navMode);
  useMainWindowServices();
  useDownloadIpc();
  const {
    explorerWebviewHostRef,
    lastExplorerUrl,
    showExplorerToolbar,
    onExplorerBack,
    onExplorerForward,
    onExplorerReload,
    onExplorerNavigate,
  } = useExplorerWebview({
    activeTab,
    navMode,
    navSurfacesReady,
    downloaderOpen,
    settingsOpen,
    shellBlocked,
    isMainMaximized,
    mainContentRef,
  });
  useExplorerProfileEvents(navMode, shellBlocked);
  useRemotePageScripts();
  useWindowHandoffs();
  useFolderAudioNeighbors();
  useAppHotkeys(navMode, shellBlocked, miniKind, searchInputRef);

  useEffect(() => {
    try {
      const kind = miniKindFromWindowLabel(getCurrentWindow().label);
      if (kind) setMiniKind(kind);
    } catch (e) {
      console.error("Window detection failed", e);
    }
  }, []);

  useEffect(() => {
    if (isSearchExpanded && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchExpanded]);

  const {
    open: radialNavOpen,
    anchor: radialNavAnchor,
    openPointer: radialNavOpenPointer,
    presentation: radialNavPresentation,
  } = useAltRadialNav(shellBlocked);

  const handleRadialCenterClick = useCallback(() => {
    cycleNavMode();
    if (onboardingOpen) notifyOnboardingModeSwap();
  }, [cycleNavMode, onboardingOpen]);

  const miniRoot = miniWindowRoot(miniKind);
  if (miniRoot !== undefined) return miniRoot;

  return (
    <DevCaptureChromeProvider>
    <CrashRecoveryPreviewContext.Provider value={crashRecoveryPreview}>
    <MainPlaybackHost>
    <div
      className={`h-screen w-screen text-stone-50 font-sans flex overflow-hidden select-none relative rf-main-window-shell ${
        isMainMaximized
          ? "rf-main-window-shell--maximized"
          : "rf-main-window-shell--rounded"
      }`}
      style={{ backgroundColor: navMode === "music" ? "var(--music-bg, #0a0a0a)" : "var(--rf-bezel)" }}
      data-music-mode={navMode === "music" ? "true" : undefined}
    >
      <DesktopIslandOverlayDriver enabled={!shellBlocked} />
      <RfScrollbarHost />
      <AppTooltipLayer />
      <FindBarHost />
      <GlanceHost />

      <RadialNavOverlay
        open={radialNavOpen}
        anchor={radialNavAnchor}
        openPointer={radialNavOpenPointer}
        presentation={radialNavPresentation}
        onNavigate={(tab) => setActiveTab(tab)}
        onCenterClick={handleRadialCenterClick}
      />

      {!shellBlocked ? (
        <SettingsView open={settingsOpen} onClose={closeSettings} />
      ) : null}
      {!shellBlocked ? (
        <DownloaderOverlay
          open={downloaderOpen}
          onClose={closeDownloader}
          internalDir={internalVault}
          storageFull={storageBlocksNewDownloads}
        />
      ) : null}

      {showExplorerToolbar && (
        <ExplorerTitlebarNav
          left={sidebarChromeLeft}
          onBack={() => void onExplorerBack()}
          onForward={() => void onExplorerForward()}
          onReload={() => void onExplorerReload()}
        />
      )}

      {/* Window Controls */}
      <WindowControls
        isMaximized={isMainMaximized}
        onExportUsbClick={() => void handleExportUsbTitlebar()}
        hasRemovableDrive={hasRemovableDrive}
        showExportButton={settings.showExportInTitlebar === true}
        navMode={navMode}
        updaterPhase={updaterPhase}
        updaterVersion={updaterVersion}
        showExplorerQueueToolbar={showExplorerToolbar}
        storageBlocksNewDownloads={storageBlocksNewDownloads}
        settingsOpen={settingsOpen}
        onToggleSettings={() => (settingsOpen ? closeSettings() : openSettings())}
      />
      <NotificationCenterPopover />

      {!shellBlocked && <ActivityIsland />}

      <TitlebarDragRegion navMode={navMode} />

      <WindowResizeEdges active={!isMainMaximized} />

      <div className="relative flex min-h-0 min-w-0 flex-1">
      {musicShellMounted ? (
        <motion.div
          className="absolute inset-0 flex min-h-0 min-w-0"
          {...shellMotion("music")}
          inert={navMode !== "music"}
        >
          <Activity mode={shellActivity("music")}>
            <MusicShell
              nativeSurfacesReady={navSurfacesReady && navMode === "music"}
              nativeSurfacesCovered={settingsOpen}
            />
          </Activity>
        </motion.div>
      ) : null}
      {defaultShellMounted ? (
      <motion.div
        className="absolute inset-0 flex min-h-0 min-w-0"
        {...shellMotion("default")}
        inert={navMode !== "default"}
      >
      <Activity mode={shellActivity("default")}>
      <AppSidebarRail
        activeTab={activeTab}
        settingsOpen={settingsOpen}
        downloaderOpen={downloaderOpen}
        navMode={navMode}
        captureScreenLabel={downloaderOpen ? "downloader" : activeTab}
        disabled={shellBlocked}
        onSelectTab={(tab) => {
          if (tab === "settings") {
            if (settingsOpen) closeSettings();
            else openSettings();
            return;
          }
          if (tab === "downloader") {
            if (downloaderOpen) closeDownloader();
            else openDownloader();
            return;
          }
          setActiveTab(tab);
        }}
      />

      {/* ── Right Column (tab chrome above recessed content field) ─ */}
      <div className="rf-chrome-column flex-1 flex flex-col min-w-0 min-h-0 pt-[var(--rf-titlebar-h)] relative bg-[color:var(--rf-bezel)]">

        {/* Gallery tab strip */}
        <GalleryTabStrip
          visible={((activeTab === "media" && !selectedPlaylist) || gamesStrip) && !shellBlocked}
          gamesStrip={gamesStrip}
          hasPageStrip={hasPageStrip}
          stripTabs={stripTabs}
          closeGamePage={closeGamePage}
        />

        {/* Gallery search/settings tab bulge */}
        {(activeTab === "media" && !shellBlocked) && (
          <GallerySearchBulge
            searchInputRef={searchInputRef}
            onOpenRecentlyDeleted={() => setRecentlyDeletedOpen(true)}
          />
        )}

        {/* ── Main Content ─────────────────────────────── */}
        <div className={`flex-1 relative z-0 mr-1.5 bg-[color:var(--rf-well)] rounded-xl overflow-hidden rf-main-content-shell ${activeTab === "explorer" ? "" : "mb-1.5"}`}>
          <div
            ref={explorerWebviewHostRef}
            {...nativeSurfaceProps(explorerSurfaceLabel())}
            className="absolute inset-0 z-[1] pointer-events-none transition-opacity duration-200 ease-out"
            style={{
              opacity:
                activeTab === "explorer" &&
                !shellBlocked &&
                !downloaderOpen &&
                !settingsOpen
                  ? 1
                  : 0,
            }}
            aria-hidden
          />
          {isMainUrlDropHover ? (
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 z-[25] rounded-xl border-2 border-dashed border-[color:color-mix(in_srgb,var(--accent),transparent_55%)] bg-[color:color-mix(in_srgb,var(--accent),transparent_93%)]"
            />
          ) : null}
          <main
            ref={assignMainScrollAndUrlDropRef}
            className={`absolute inset-0 min-h-full bg-[color:var(--rf-well)] ${activeTab === "explorer" ? "overflow-hidden" : "overflow-y-auto rf-scrollbar"}`}
          >
            <MainTabPages activeTab={activeTab} playerViewRef={playerViewRef} />
          </main>
        </div>
        {activeTab === "explorer" ? (
          <ExplorerBottomBar
            url={lastExplorerUrl}
            storageBlocksNewDownloads={storageBlocksNewDownloads}
            onNavigate={(url) => void onExplorerNavigate(url)}
          />
        ) : null}
        </div>
      </Activity>
      </motion.div>
      ) : null}
      </div>

      <CodecPackSheet />

      {(navMode === "music" || activeTab !== "explorer") && (
        <>
          <AppToastHost clearPlayerDock={clearPlayerDock} tips />
          <WelcomeCornerQuest />
          <StarterUnlockToast />
        </>
      )}
      {backgroundVideoFile ? (
        <BackgroundVideoPlayer
          file={backgroundVideoFile}
          visible={videoPlayerShellVisible}
          chromeHidden={chromeHidden}
          sidebarChromeLeft={sidebarChromeLeft}
          playerViewRef={playerViewRef}
        />
      ) : null}

      <WhatsNewDialog
        open={postInstall != null}
        version={postInstallShown?.version ?? ""}
        notes={postInstallShown?.notes ?? ""}
        onDismiss={() => setPostInstall(null)}
        raisePill={clearPlayerDock}
        onFolded={setWhatsNewFolded}
      />
      <WelcomeScreen blocked={shellBlocked} />
      <StarFlight clearPlayerDock={clearPlayerDock} />
      {onboardingOpen && !shellBlocked && !welcomeOpen && (
        <OnboardingFlow
          key={onboardingNonce}
          onComplete={() => setOnboardingOpen(false)}
        />
      )}

      <UpdaterFullWindowUpdate
        phase={updaterPhase}
        downloaded={updaterDownloaded}
        contentLength={updaterContentLength}
        errorMessage={updaterInstallError}
        onRetry={() => void handleInstallRestart()}
        onDismissFailed={dismissFailedUpdate}
      />

      <AppDialogHosts />
      <RecentlyDeletedModal
        open={recentlyDeletedOpen}
        onClose={() => setRecentlyDeletedOpen(false)}
      />

      <AnimatePresence>
      {crashRecoveryPreview ? (
        <CrashRecoveryScreen
          key="crash-preview"
          variant={crashRecoveryPreview}
          message={CRASH_RECOVERY_PREVIEW_SAMPLES[crashRecoveryPreview].message}
          detail={CRASH_RECOVERY_PREVIEW_SAMPLES[crashRecoveryPreview].detail}
          preview
          className="rf-crash-screen fixed inset-0 z-[100000] flex flex-col overflow-hidden"
          onReload={() => setCrashRecoveryPreview(null)}
        />
      ) : null}
      </AnimatePresence>
    </div>
    </MainPlaybackHost>
    </CrashRecoveryPreviewContext.Provider>
    </DevCaptureChromeProvider>
  );
}

export default App;
