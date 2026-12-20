import { useEffect } from "react";
import { debugLog } from "@/debug/debugLog";
import type { MusicExplorePageContext } from "@/lib/musicExplorePageContext";
import type { MusicDetail, MusicView } from "@/store/types";

export function logMusicExploreNavigation(
  source: string,
  detail: Record<string, unknown>,
): void {
  debugLog("music.explore-nav", "info", source, detail);
}

export function useMusicExploreShellStateLog({
  activeView,
  exploreWebviewActive,
  showExploreStrip,
  musicDetail,
  playerExpanded,
  currentUrl,
  pageContext,
}: {
  activeView: MusicView;
  exploreWebviewActive: boolean;
  showExploreStrip: boolean;
  musicDetail: MusicDetail | null;
  playerExpanded: boolean;
  currentUrl: string;
  pageContext: MusicExplorePageContext;
}) {
  useEffect(() => {
    logMusicExploreNavigation("shell-state", {
      activeView,
      exploreWebviewActive,
      showExploreStrip,
      musicDetail: musicDetail ? musicDetail.kind : null,
      playerExpanded,
      currentUrl,
      kind: pageContext.kind,
      pageTitle: pageContext.pageTitle,
      actionUrl: pageContext.actionUrl,
      canDownloadPlaylist: pageContext.canDownloadPlaylist,
      hint: pageContext.hint,
    });
  }, [
    activeView,
    exploreWebviewActive,
    showExploreStrip,
    musicDetail,
    playerExpanded,
    currentUrl,
    pageContext,
  ]);
}
