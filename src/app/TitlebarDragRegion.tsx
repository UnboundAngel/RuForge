import { MUSIC_TOP_BAR_HALF_WIDTH_PX } from "@/components/music/musicTopBarLayout";
import { SIDEBAR_RAIL_W } from "@/lib/sidebarLayout";
import type { NavMode } from "@/store/types";

/** Tauri starts a drag only when the hit element (or a "deep" ancestor) carries the
 *  attribute, so the strip runs under WindowControls (z-100, itself a deep region) to leave no dead gap. */
export function TitlebarDragRegion({ navMode }: { navMode: NavMode }) {
  if (navMode === "music") {
    return (
      <>
        {/* Music: gaps for the logo (left) and the centered Home + search bar (MusicTopBar). */}
        <div
          className="rf-autohide-chrome fixed top-0 z-[50] h-[var(--rf-titlebar-h)]"
          style={{ left: 60, width: `max(0px, calc(50% - ${MUSIC_TOP_BAR_HALF_WIDTH_PX + 60}px))` }}
          data-tauri-drag-region
        />
        <div
          className="rf-autohide-chrome fixed right-0 top-0 z-[50] h-[var(--rf-titlebar-h)]"
          style={{ left: `calc(50% + ${MUSIC_TOP_BAR_HALF_WIDTH_PX}px)` }}
          data-tauri-drag-region
        />
      </>
    );
  }
  return (
    <div
      className="rf-autohide-chrome fixed right-0 top-0 z-[50] h-[var(--rf-titlebar-h)]"
      style={{ left: SIDEBAR_RAIL_W }}
      data-tauri-drag-region
    />
  );
}
