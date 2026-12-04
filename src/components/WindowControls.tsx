import { Icon } from "@iconify/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { UpdaterStatusIndicator, type UpdaterPhase } from "./UpdaterLayers";
import { ExplorerWatchQueueButton } from "./ExplorerWatchQueueButton";
import { ExplorerFollowButton } from "./watchlist/ExplorerFollowButton";
import { NotificationBellButton } from "./notifications/NotificationBellButton";
import { TitlebarHoverButton } from "./TitlebarHoverButton";
import { YouTubeProfileChip } from "./music/YouTubeProfileChip";
import { useSnapHoverRecovery } from "../lib/useSnapHoverRecovery";

export const WindowControls = ({
  isMaximized,
  onExportUsbClick,
  hasRemovableDrive,
  showExportButton,
  navMode,
  updaterPhase,
  updaterVersion,
  showExplorerQueueToolbar,
  storageBlocksNewDownloads,
  settingsOpen,
  onToggleSettings,
}: {
  isMaximized: boolean;
  onExportUsbClick: () => void;
  hasRemovableDrive: boolean;
  showExportButton: boolean;
  navMode: string;
  updaterPhase: UpdaterPhase;
  updaterVersion: string | null;
  showExplorerQueueToolbar: boolean;
  storageBlocksNewDownloads: boolean;
  settingsOpen: boolean;
  onToggleSettings: () => void;
}) => {
  const appWindow = getCurrentWindow();
  useSnapHoverRecovery("ruforge-tb-maximize");

  return (
    <div
      className="rf-autohide-chrome fixed top-0 right-0 z-[100] flex h-[var(--rf-titlebar-h)] items-center pr-2 pointer-events-auto"
      data-tauri-drag-region="deep"
    >
      <div className="mr-3">
        <UpdaterStatusIndicator phase={updaterPhase} version={updaterVersion} />
      </div>

      {showExplorerQueueToolbar && <ExplorerFollowButton />}

      {showExplorerQueueToolbar && (
        <ExplorerWatchQueueButton
          storageBlocksNewDownloads={storageBlocksNewDownloads}
        />
      )}

      <NotificationBellButton />

      {navMode === "music" && (
        <TitlebarHoverButton
          tooltip="Settings"
          aria-label="Settings"
          aria-pressed={settingsOpen}
          onClick={onToggleSettings}
          className={settingsOpen ? "text-[color:var(--music-accent)]" : ""}
        >
          <Icon icon="tabler:settings" width={18} height={18} />
        </TitlebarHoverButton>
      )}

      {showExportButton && navMode !== "music" && (
        <TitlebarHoverButton
          tooltip={
            hasRemovableDrive
              ? "Export to removable drive"
              : "Export media bundle"
          }
          onClick={onExportUsbClick}
        >
          <Icon
            icon={
              hasRemovableDrive ? "tabler:device-usb-filled" : "tabler:device-usb"
            }
            width={18}
            height={18}
          />
        </TitlebarHoverButton>
      )}

      <YouTubeProfileChip
        size="sm"
        className="h-10 flex items-center justify-end shrink-0 self-center"
      />

      <div className="w-px h-4 bg-stone-500/20 mx-1" />

      <button
        onClick={() => appWindow.minimize()}
        className="w-10 h-10 flex items-center justify-center text-stone-500 hover:text-stone-100 transition-colors"
      >
        <Icon icon="tabler:minus" fontSize={16} />
      </button>

      <button
        id="ruforge-tb-maximize"
        onClick={() => appWindow.toggleMaximize()}
        className="w-10 h-10 flex items-center justify-center text-stone-500 hover:text-stone-100 snap-hover:text-stone-100 transition-colors"
      >
        <Icon icon={isMaximized ? "tabler:minimize" : "tabler:maximize"} fontSize={14} />
      </button>

      <button
        onClick={() => appWindow.close()}
        className="w-10 h-10 flex items-center justify-center text-stone-500 hover:text-red-500 transition-colors"
      >
        <Icon icon="tabler:x" fontSize={16} />
      </button>
    </div>
  );
};
