import { useRef, type Ref } from "react";
import { createPortal } from "react-dom";
import { mainWindowPortalRoot } from "@/lib/mainWindowFrame";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { Icon } from "@iconify/react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { UpdaterStatusIndicator, type UpdaterPhase } from "./UpdaterLayers";
import { ExplorerWatchQueueButton } from "./ExplorerWatchQueueButton";
import { ExplorerFollowButton } from "./watchlist/ExplorerFollowButton";
import { NotificationBellButton } from "./notifications/NotificationBellButton";
import { TitlebarHoverButton } from "./TitlebarHoverButton";
import { YouTubeProfileChip } from "./music/YouTubeProfileChip";
import { useSnapLayoutButton } from "../lib/snapLayout";
import { useWelcomeStore } from "./welcome/welcomeStore";
import { useDevCaptureViewer } from "@/lib/devCaptureViewerStore";

// The button keeps the full title bar height so the top edge stays clickable; only the inner box lights up.
const windowControlClass =
  "w-8 h-10 flex items-center justify-center text-stone-500 transition-colors duration-150 active:[&>span]:scale-[0.94]";
const windowControlBoxClass =
  "flex h-7 w-7 items-center justify-center rounded-md transition-[background-color,transform] duration-150";
const NEUTRAL_HOVER =
  "hover:text-stone-100 [&:hover>span]:bg-stone-400/15 snap-hover:text-stone-100 snap-hover:[&>span]:bg-stone-400/15";
const CLOSE_HOVER = "hover:text-red-400 [&:hover>span]:bg-red-500/15";

const WindowControlButton = ({
  label,
  icon,
  size,
  hover,
  onClick,
  buttonRef,
}: {
  label: string;
  icon: string;
  size: number;
  hover: string;
  onClick: () => void;
  buttonRef?: Ref<HTMLButtonElement>;
}) => (
  <button
    ref={buttonRef}
    type="button"
    aria-label={label}
    onClick={onClick}
    className={`${windowControlClass} ${hover}`}
  >
    <span className={windowControlBoxClass}>
      <Icon icon={icon} fontSize={size} />
    </span>
  </button>
);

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
  const maximizeRef = useRef<HTMLButtonElement>(null);
  useSnapLayoutButton(maximizeRef);
  // First launch has no account, notifications or updates to show yet: the welcome keeps only the window buttons.
  // These paint above the welcome, so they wait for it to start lifting, not for it to close.
  const welcomeOpen = useWelcomeStore((s) => s.covering);
  const captureViewerOpen = useDevCaptureViewer((s) => s.open);

  // Portaled out of the window shell: the shell isolates its stacking, so inside it the dialogs (portaled
  // to body) would always paint over the window buttons.
  return createPortal(
    <div
      className={`rf-autohide-chrome fixed top-0 right-0 ${OVERLAY_Z_CLASS.windowChrome} flex h-[var(--rf-titlebar-h)] items-center pr-2 pointer-events-auto`}
      data-tauri-drag-region="deep"
      data-music-mode={navMode === "music" ? "true" : undefined}
    >
      {welcomeOpen || captureViewerOpen ? null : (
        <>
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

          {/* pr-2.5 plus the hairline's mx-1 matches the 14px a w-8 control leaves around its glyph, so the gaps either side of the hairline read even, like Discord's. */}
          <YouTubeProfileChip
            size="sm"
            className="h-10 flex items-center shrink-0 self-center pr-2.5"
          />

          <div className="w-px h-4 bg-stone-500/20 mx-1" />
        </>
      )}

      <WindowControlButton
        label="Minimize"
        icon="tabler:minus"
        size={16}
        hover={NEUTRAL_HOVER}
        onClick={() => void appWindow.minimize()}
      />

      <WindowControlButton
        buttonRef={maximizeRef}
        label={isMaximized ? "Restore" : "Maximize"}
        icon={isMaximized ? "tabler:minimize" : "tabler:maximize"}
        size={14}
        hover={NEUTRAL_HOVER}
        onClick={() => void appWindow.toggleMaximize()}
      />

      <WindowControlButton
        label="Close"
        icon="tabler:x"
        size={16}
        hover={CLOSE_HOVER}
        onClick={() => void appWindow.close()}
      />
    </div>,
    mainWindowPortalRoot(),
  );
};
