import { cn } from "@/lib/utils";
import type { MusicView } from "@/store/types";
import type { MusicExplorePageContext } from "@/lib/musicExplorePageContext";
import { MusicNav } from "../MusicNav";
import { LibrarySidebar } from "../library-sidebar/LibrarySidebar";
import { MusicNavBackCell } from "../MusicNavBackCell";
import { MusicExploreDownloadPanel } from "../MusicExploreDownloadPanel";
import { ExploreDownloadDockChip } from "../explore-download/ExploreDownloadDockChip";
import type { useMusicExplorePanel } from "./useMusicExplorePanel";

const SIDEBAR_FULL = "var(--music-sidebar-width)";
const SIDEBAR_COLLAPSED = "var(--music-library-collapsed-width)";

type Props = {
  activeView: MusicView;
  onSelectView: (view: MusicView) => void;
  shellBlack: boolean;
  navCollapsed: boolean;
  onToggleCollapse: () => void;
  onBack: () => void;
  panel: ReturnType<typeof useMusicExplorePanel>;
  explorePanelUrl: string;
  pageContext: MusicExplorePageContext;
  webviewHarvestUrls: string[];
};

/** Left island: Spotify "Your Library" panel (expanded or cover rail), Back to RuForge at the bottom. */
export function MusicShellLeftColumn({
  activeView,
  onSelectView,
  shellBlack,
  navCollapsed,
  onToggleCollapse,
  onBack,
  panel,
  explorePanelUrl,
  pageContext,
  webviewHarvestUrls,
}: Props) {
  const {
    downloadCelebrating,
    setDockMinimized,
    showExplorePanel,
    explorePanelDockMode,
    keepExplorePanelMounted,
    showDownloadDockChip,
    closeExplorePanel,
    openFromDockChip,
  } = panel;
  const leftSlotWidth = navCollapsed ? SIDEBAR_COLLAPSED : SIDEBAR_FULL;

  return (
    <div
      className="flex flex-col shrink-0 min-h-0 overflow-hidden transition-[width] duration-200 ease-out"
      style={{
        width: leftSlotWidth,
        background: shellBlack ? "var(--music-bg)" : "var(--music-surface)",
        borderRadius: "var(--music-panel-radius)",
      }}
    >
      <div className="flex-1 min-h-0 basis-0 overflow-hidden">
        <MusicNav
          activeView={activeView}
          onSelect={onSelectView}
          collapsed={navCollapsed}
          onToggleCollapse={onToggleCollapse}
          footerSlot={
            showDownloadDockChip ? (
              <ExploreDownloadDockChip
                celebrating={downloadCelebrating}
                navCollapsed={navCollapsed}
                onClick={openFromDockChip}
              />
            ) : undefined
          }
          panelSlot={
            <>
              {(!showExplorePanel || navCollapsed) && <LibrarySidebar collapsed={navCollapsed} />}
              {keepExplorePanelMounted ? (
                <div className={cn("flex flex-1 min-h-0 flex-col", (!showExplorePanel || navCollapsed) && "hidden")}>
                  <MusicExploreDownloadPanel
                    url={explorePanelUrl}
                    shelfLinks={pageContext.shelfLinks}
                    harvestedTracklist={pageContext.harvestedTracklist}
                    pageTitle={pageContext.pageTitle}
                    webviewHarvestUrls={webviewHarvestUrls}
                    collapsed={navCollapsed}
                    dockMinimized={explorePanelDockMode}
                    onClose={closeExplorePanel}
                    onMinimize={() => setDockMinimized(true)}
                    celebrating={downloadCelebrating}
                  />
                </div>
              ) : null}
            </>
          }
        />
      </div>
      <MusicNavBackCell
        collapsed={navCollapsed}
        shellBlack={shellBlack}
        inLeftStack
        onBack={onBack}
      />
    </div>
  );
}
