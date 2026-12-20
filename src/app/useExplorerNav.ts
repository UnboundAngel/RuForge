import { useCallback, useEffect, type MutableRefObject } from "react";
import { invoke } from "@tauri-apps/api/core";
import { useRuforgeStore, type ActiveTab } from "@/store/ruforgeStore";
import type { NavMode } from "@/store/types";
import { isTrustedExplorerUrl } from "@/lib/trustedMediaPath";
import { setRadialNavSurfaceActive } from "@/lib/radialNavOverlayHost";
import { explorerNavigateOrReloadScript } from "@/explorerWebviewLifecycle";

interface ExplorerNavParams {
  activeTab: ActiveTab;
  navMode: NavMode;
  downloaderOpen: boolean;
  settingsOpen: boolean;
  shellBlocked: boolean;
  labelRef: MutableRefObject<string>;
  lastExplorerUrlRef: MutableRefObject<string>;
  setLastExplorerUrl: (url: string) => void;
}

export function useExplorerNav({
  activeTab,
  navMode,
  downloaderOpen,
  settingsOpen,
  shellBlocked,
  labelRef,
  lastExplorerUrlRef,
  setLastExplorerUrl,
}: ExplorerNavParams) {
  useEffect(() => {
    if (activeTab !== "explorer" || shellBlocked) return;
    let alive = true;
    const tick = async () => {
      try {
        if (useRuforgeStore.getState().explorerNavTarget) return;
        const u = await invoke<string>("get_embedded_explorer_webview_url");
        if (alive && !useRuforgeStore.getState().explorerNavTarget) setLastExplorerUrl(u);
      } catch {
        /* Embedded explorer webview not mounted yet */
      }
    };
    void tick();
    const id = window.setInterval(() => void tick(), 800);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [activeTab, shellBlocked, setLastExplorerUrl]);

  const showExplorerToolbar =
    activeTab === "explorer" &&
    navMode !== "music" &&
    !shellBlocked &&
    !downloaderOpen &&
    !settingsOpen;

  useEffect(() => {
    const label = labelRef.current;
    setRadialNavSurfaceActive(label, showExplorerToolbar);
    return () => setRadialNavSurfaceActive(label, false);
  }, [showExplorerToolbar, labelRef]);

  const onExplorerBack = useCallback(async () => {
    try {
      await invoke("eval_in_webview", {
        label: labelRef.current,
        script: "window.history.back()",
      });
    } catch (e) {
      console.error(e);
    }
  }, [labelRef]);

  const onExplorerForward = useCallback(async () => {
    try {
      await invoke("eval_in_webview", {
        label: labelRef.current,
        script: "window.history.forward()",
      });
    } catch (e) {
      console.error(e);
    }
  }, [labelRef]);

  const onExplorerReload = useCallback(async () => {
    try {
      const last = lastExplorerUrlRef.current.trim();
      const url = isTrustedExplorerUrl(last) ? last : "https://www.youtube.com";
      await invoke("eval_in_webview", {
        label: labelRef.current,
        script: explorerNavigateOrReloadScript(url),
      });
    } catch (e) {
      console.error(e);
    }
  }, [labelRef, lastExplorerUrlRef]);

  const onExplorerNavigate = useCallback(
    async (url: string) => {
      setLastExplorerUrl(url);
      try {
        await invoke("eval_in_webview", {
          label: labelRef.current,
          script: explorerNavigateOrReloadScript(url),
        });
      } catch (e) {
        console.error(e);
      }
    },
    [setLastExplorerUrl, labelRef],
  );

  return { showExplorerToolbar, onExplorerBack, onExplorerForward, onExplorerReload, onExplorerNavigate };
}
