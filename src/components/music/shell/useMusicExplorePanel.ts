import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { useStoreDownloadCelebrations } from "@/hooks/useMusicDownloadCelebrations";
import { classifyMusicExploreUrl } from "@/youtubeUrl";
import { enqueuePastedExploreWatch } from "@/lib/enqueuePastedExploreWatch";
import {
  resolveExplorePanelUrl,
  type MusicExplorePageContext,
} from "@/lib/musicExplorePageContext";
import type { MusicView } from "@/store/types";

/** Explore download panel and dock chip state: open/paste modes and the minimized dock session. */
export function useMusicExplorePanel(
  activeView: MusicView,
  resyncExploreWebview: () => void,
  setNavCollapsed: Dispatch<SetStateAction<boolean>>,
  setMusicView: (view: MusicView) => void,
) {
  const downloadCelebrating = useStoreDownloadCelebrations();
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelMode, setPanelMode] = useState<"pick" | "paste">("pick");
  const [pasteUrl, setPasteUrl] = useState("");
  const [dockMinimized, setDockMinimized] = useState(false);
  const [dockPanelSession, setDockPanelSession] = useState(false);

  const showExplorePanel = activeView === "explore" && panelOpen;
  const hasActiveDownloadJobs = useRuforgeStore((s) =>
    s.downloadJobs.some(
      (j) => j.status === "queued" || j.status === "downloading" || j.status === "paused",
    ),
  );
  const explorePanelDockMode = dockMinimized || !showExplorePanel;

  useEffect(() => {
    if (explorePanelDockMode && hasActiveDownloadJobs) {
      setDockPanelSession(true);
      return;
    }
    if (!hasActiveDownloadJobs && !downloadCelebrating && dockPanelSession) {
      const t = window.setTimeout(() => setDockPanelSession(false), 2400);
      return () => window.clearTimeout(t);
    }
  }, [
    explorePanelDockMode,
    hasActiveDownloadJobs,
    downloadCelebrating,
    dockPanelSession,
  ]);

  const keepExplorePanelMounted =
    showExplorePanel ||
    hasActiveDownloadJobs ||
    downloadCelebrating != null ||
    (explorePanelDockMode && dockPanelSession);
  const showDownloadDockChip =
    downloadCelebrating != null ||
    hasActiveDownloadJobs ||
    explorePanelDockMode;

  const closeExplorePanel = useCallback(() => {
    setPanelOpen(false);
    setPanelMode("pick");
    setPasteUrl("");
    setDockMinimized(false);
    resyncExploreWebview();
  }, [resyncExploreWebview]);

  const handlePasteUrlReady = useCallback((url: string) => {
    const kind = classifyMusicExploreUrl(url);
    if (kind === "watch") {
      setPanelMode("pick");
      setPasteUrl("");
      setPanelOpen(false);
      void enqueuePastedExploreWatch(url).then((decision) => {
        if (decision === "enqueue") {
          // Singles stay dock-only; do not expand the Explore download panel.
          setDockMinimized(true);
          setDockPanelSession(true);
        }
      });
      return;
    }

    setPasteUrl(url);
    setPanelMode("pick");
    setPanelOpen(true);
    setNavCollapsed(false);
  }, [setNavCollapsed]);

  useEffect(() => {
    if (activeView !== "explore") {
      setPanelOpen(false);
      setPanelMode("pick");
      setPasteUrl("");
    }
  }, [activeView]);

  const openFromDockChip = () => {
    setDockMinimized(false);
    if (activeView !== "explore") setMusicView("explore");
    if (!panelOpen) setPanelOpen(true);
  };
  const pickTracks = () => {
    setPasteUrl("");
    setPanelMode("pick");
    setPanelOpen(true);
  };
  const activatePaste = () => {
    setPanelMode("paste");
    setPasteUrl("");
    setPanelOpen(false);
    setNavCollapsed(false);
  };
  const deactivatePaste = () => {
    setPanelMode("pick");
    setPasteUrl("");
    setPanelOpen(false);
    setDockMinimized(false);
    resyncExploreWebview();
  };

  return {
    downloadCelebrating,
    panelOpen,
    panelMode,
    pasteUrl,
    setDockMinimized,
    setDockPanelSession,
    showExplorePanel,
    hasActiveDownloadJobs,
    explorePanelDockMode,
    keepExplorePanelMounted,
    showDownloadDockChip,
    closeExplorePanel,
    handlePasteUrlReady,
    openFromDockChip,
    pickTracks,
    activatePaste,
    deactivatePaste,
  };
}

/** Freezes the panel URL while hidden so webview navigation does not trigger needless loads. */
export function useExplorePanelUrl(
  showExplorePanel: boolean,
  pasteUrl: string,
  pageContext: MusicExplorePageContext,
  currentUrl: string,
) {
  const panelUrlRef = useRef(resolveExplorePanelUrl(pasteUrl, pageContext, currentUrl));
  const currentPanelUrl = resolveExplorePanelUrl(pasteUrl, pageContext, currentUrl);
  if (showExplorePanel) panelUrlRef.current = currentPanelUrl;
  const explorePanelUrl = showExplorePanel ? currentPanelUrl : panelUrlRef.current;
  const webviewHarvestUrls = [
    currentUrl,
    pageContext.url,
    pageContext.actionUrl,
    pageContext.browseTargetUrl,
  ].filter((u): u is string => Boolean(u?.trim()));
  return { explorePanelUrl, webviewHarvestUrls };
}
