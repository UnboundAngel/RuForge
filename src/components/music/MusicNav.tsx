import type { ReactNode } from "react";
import { BladeIcon } from "@/components/icons/blade/BladeIcon";
import { PanelToggleIcon } from "@/components/icons/blade/PanelToggleIcon";
import { UpdateAvailableButton } from "@/components/UpdateAvailableButton";
import { useHotkeyTooltip } from "@/hooks/useHotkeys";
import { cn } from "@/lib/utils";
import { StateToggleButton } from "@/components/ui/StateToggleButton";
import { MusicNavCreateButton } from "./MusicNavCreateButton";
import { MUSIC_ICON_HOVER } from "./musicNavStyles";
import "./library-sidebar/librarySidebar.css";

import type { MusicView } from "@/store/types";

type Props = {
  activeView: MusicView;
  onSelect: (view: MusicView) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  /** Library list, or the Explore download panel while it is open. */
  panelSlot?: ReactNode;
  /** Rendered above Back button (e.g. minimized download dock chip). */
  footerSlot?: ReactNode;
};

const ICON_BTN =
  "rf-music-tooltip-anchor rf-music-press shrink-0 flex items-center justify-center rounded-full text-white/60 hover:text-white";
const TOGGLE = "rf-music-tooltip-anchor rf-music-press text-white/60 hover:text-white";
const TOGGLE_ICON = 22;
/** Both states pin the toggle 16px in from the left at the same height, so it holds still. */
const TOGGLE_ROW = "flex items-center shrink-0 h-14 pl-4";

/**
 * Collapsed rail: library icon that turns into the open icon on hover, like Spotify's. Both sidebar
 * states render this at the same place, so the panel icon stays mounted and can redraw between them.
 */
function ToggleIcon({ collapsed }: { collapsed: boolean }) {
  return (
    <span className="relative inline-flex shrink-0" style={{ width: TOGGLE_ICON, height: TOGGLE_ICON }} aria-hidden>
      {collapsed && <BladeIcon name="music-library" size={TOGGLE_ICON} className="rf-music-rail-icon absolute inset-0" />}
      <PanelToggleIcon
        open={!collapsed}
        size={TOGGLE_ICON}
        className={cn("absolute inset-0", collapsed ? "rf-music-rail-icon" : "rf-music-nav-head-icon")}
        data-swap={collapsed ? "in" : undefined}
      />
    </span>
  );
}

/**
 * Spotify's "Your Library" panel. Home and YouTube Music search live in the top bar
 * (MusicTopBar), so the sidebar is only the library: header, filters, and playlists.
 */
export function MusicNav({ activeView, onSelect, collapsed, onToggleCollapse, panelSlot, footerSlot }: Props) {
  const libraryActive = activeView === "library";
  const openTooltip = useHotkeyTooltip("Open Your Library", "music.toggleNav");
  const collapseTooltip = useHotkeyTooltip("Collapse Your Library", "music.toggleNav");
  const fullLibraryTooltip = useHotkeyTooltip("Show full library", "music.goLibrary");

  if (collapsed) {
    return (
      <nav className="flex flex-col h-full w-full overflow-hidden">
        <div className={TOGGLE_ROW}>
          <StateToggleButton label={openTooltip} onClick={onToggleCollapse} className={cn(TOGGLE, "group/toggle")}>
            <ToggleIcon collapsed />
          </StateToggleButton>
        </div>
        {/* Holds the height of the expanded search and filter rows, so the covers below never move. */}
        <div className="rf-lib-tools flex items-center pl-4">
          <MusicNavCreateButton className={cn(ICON_BTN, "w-10 h-10 bg-white/[0.07]", MUSIC_ICON_HOVER)} iconSize={20} />
        </div>
        <div className="flex-1 min-h-0 flex flex-col">{panelSlot}</div>
        <div className="shrink-0 pb-2 px-1.5 flex flex-col items-center gap-1">
          <UpdateAvailableButton surface="music-rail" />
          {footerSlot}
        </div>
      </nav>
    );
  }

  return (
    <nav className="rf-music-nav flex flex-col h-full w-full overflow-hidden">
      <div className={cn(TOGGLE_ROW, "gap-2 pr-3")}>
        <StateToggleButton label={collapseTooltip} onClick={onToggleCollapse} className={TOGGLE}>
          <ToggleIcon collapsed={false} />
        </StateToggleButton>
        <span className="rf-music-nav-head-label pointer-events-none min-w-0 mr-auto truncate text-base font-bold text-white/80">
          Your Library
        </span>
        <MusicNavCreateButton className={cn(ICON_BTN, "w-8 h-8 bg-white/[0.07]", MUSIC_ICON_HOVER)} iconSize={18} />
        <button
          type="button"
          onClick={() => onSelect("library")}
          className={cn(
            ICON_BTN,
            "w-8 h-8",
            MUSIC_ICON_HOVER,
            libraryActive && "text-[color:var(--music-accent)] hover:text-[color:var(--music-accent)]",
          )}
          aria-label={fullLibraryTooltip}
          data-tooltip={fullLibraryTooltip}
        >
          <BladeIcon name="expand" size={16} />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-hidden flex flex-col">{panelSlot}</div>

      <div className="shrink-0 pb-2 mt-auto px-2 w-full flex flex-col gap-1">
        <UpdateAvailableButton surface="music-panel" />
        {footerSlot}
      </div>
    </nav>
  );
}
