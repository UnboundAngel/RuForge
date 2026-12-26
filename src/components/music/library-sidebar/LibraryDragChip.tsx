import { createPortal } from "react-dom";
import { AnimatePresence, motion, type MotionValue } from "framer-motion";
import { Plus } from "@/components/icons/blade/icons";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { cn } from "@/lib/utils";
import { MusicPlaylistCover } from "../MusicPlaylistCover";
import type { LibraryView, SidebarPlaylist } from "../musicLibrarySidebar";
import { songs } from "./songCount";
import { RAIL_COVER } from "./sidebarTokens";
import type { LibraryDragState } from "./useLibraryDrag";

/** The lifted chip keeps the cover size of the view it was picked up from. */
const CHIP_COVER: Record<LibraryView, string> = {
  list: "w-12 h-12 rounded-md",
  compact: "w-6 h-6 rounded-[4px]",
  wall: "w-full aspect-square rounded-md",
  banners: "w-[52px] h-[52px] rounded-md",
};

function chipBodyClass(view: LibraryView, coverOnly: boolean, wall: boolean, landing: boolean) {
  return cn(
    "flex h-full w-full items-center rounded-md bg-[#2a2a2a] transition-shadow duration-200",
    coverOnly ? "justify-center" : view === "compact" ? "gap-2.5 px-2" : "gap-3 p-2",
    wall && "p-1.5",
    landing ? "shadow-none" : "shadow-[0_14px_36px_rgba(0,0,0,0.55)]",
  );
}

/**
 * The dragged playlist, lifted off the list. Reordering it reads as a lifted row; held over
 * another playlist it shrinks, gains a plus, and names the merge target.
 */
export function LibraryDragChip({
  drag,
  playlist,
  mergeTitle,
  collapsed,
  view,
  x,
  y,
}: {
  drag: LibraryDragState | null;
  playlist: SidebarPlaylist | undefined;
  mergeTitle: string | null;
  collapsed: boolean;
  view: LibraryView;
  x: MotionValue<number>;
  y: MotionValue<number>;
}) {
  const merging = Boolean(mergeTitle);
  const wall = view === "wall" && !collapsed;
  const coverOnly = collapsed || wall;
  const shown = drag && playlist && drag.phase !== "merging";

  return createPortal(
    <AnimatePresence>
      {shown ? (
        <motion.div
          key={drag.id}
          aria-hidden
          className="pointer-events-none fixed left-0 top-0 z-[9999]"
          style={{ x, y, width: drag.width, height: drag.height }}
          initial={{ opacity: 0.6, scale: 1 }}
          animate={{
            opacity: 1,
            scale: drag.phase === "landing" ? 1 : merging ? 0.9 : 1.04,
          }}
          // Landed: the row under it is already back, so just let go. Merged: shrink into the target.
          exit={
            drag.phase === "landing"
              ? { opacity: 0, transition: { duration: 0.1 } }
              : { opacity: 0, scale: 0.4, transition: overlayPanelTransition }
          }
          transition={overlayPanelTransition}
        >
          <div
            className={chipBodyClass(view, coverOnly, wall, drag.phase === "landing")}
          >
            <ChipCover
              playlist={playlist}
              box={collapsed ? RAIL_COVER[view] : CHIP_COVER[view]}
              wall={wall}
              merging={merging}
            />
            {!coverOnly && <ChipLabel playlist={playlist} compact={view === "compact"} mergeTitle={mergeTitle} />}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}

function ChipCover({
  playlist,
  box,
  wall,
  merging,
}: {
  playlist: SidebarPlaylist;
  /** Size and rounding of the cover. */
  box: string;
  wall: boolean;
  merging: boolean;
}) {
  return (
    <span className={cn("relative shrink-0", wall && "w-full")}>
      <span className={cn("block overflow-hidden", box)}>
        <MusicPlaylistCover
          files={playlist.tracks}
          coverFile={playlist.coverFile}
          className="block w-full h-full"
          iconSize={20}
          radius="0px"
          thumb
        />
      </span>
      <motion.span
        className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--music-accent)] text-white shadow-[0_2px_6px_rgba(0,0,0,0.5)]"
        initial={false}
        animate={{ scale: merging ? 1 : 0, opacity: merging ? 1 : 0 }}
        transition={overlayPanelTransition}
      >
        <Plus size={13} />
      </motion.span>
    </span>
  );
}

function ChipLabel({
  playlist,
  compact,
  mergeTitle,
}: {
  playlist: SidebarPlaylist;
  compact: boolean;
  mergeTitle: string | null;
}) {
  const tone = mergeTitle ? "text-[color:var(--music-accent)]" : compact ? "text-white" : "text-white/60";
  const merge = mergeTitle ? `Merge into ${mergeTitle}` : null;
  if (compact) {
    return (
      <span className={cn("min-w-0 flex-1 truncate text-[14px] transition-colors duration-150", tone)}>
        {merge ?? playlist.title}
      </span>
    );
  }
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-base text-white">{playlist.title}</span>
      <span className={cn("block truncate text-sm transition-colors duration-150", tone)}>
        {merge ?? `Playlist · ${songs(playlist.tracks.length)}`}
      </span>
    </span>
  );
}
