import { createPortal } from "react-dom";
import { AnimatePresence, motion, type MotionValue } from "framer-motion";
import { Plus } from "lucide-react";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { cn } from "@/lib/utils";
import { MusicPlaylistCover } from "../MusicPlaylistCover";
import type { SidebarPlaylist } from "../musicLibrarySidebar";
import { songs } from "./songCount";
import type { LibraryDragState } from "./useLibraryDrag";

/**
 * The dragged playlist, lifted off the list. Reordering it reads as a lifted row; held over
 * another playlist it shrinks, gains a plus, and names the merge target.
 */
export function LibraryDragChip({
  drag,
  playlist,
  mergeTitle,
  collapsed,
  x,
  y,
}: {
  drag: LibraryDragState | null;
  playlist: SidebarPlaylist | undefined;
  mergeTitle: string | null;
  collapsed: boolean;
  x: MotionValue<number>;
  y: MotionValue<number>;
}) {
  const merging = Boolean(mergeTitle);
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
            className={cn(
              "flex h-full w-full items-center gap-3 rounded-md bg-[#2a2a2a] transition-shadow duration-200",
              collapsed ? "justify-center p-1.5" : "p-2",
              drag.phase === "landing" ? "shadow-none" : "shadow-[0_14px_36px_rgba(0,0,0,0.55)]",
            )}
          >
            <span className="relative shrink-0">
              <span className="block overflow-hidden rounded-md">
                <MusicPlaylistCover
                  files={playlist.tracks}
                  coverFile={playlist.coverFile}
                  className="w-12 h-12"
                  iconSize={20}
                  radius="6px"
                  thumb
                />
              </span>
              <motion.span
                className="absolute -right-1.5 -bottom-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[color:var(--music-accent)] text-white shadow-[0_2px_6px_rgba(0,0,0,0.5)]"
                initial={false}
                animate={{ scale: merging ? 1 : 0, opacity: merging ? 1 : 0 }}
                transition={overlayPanelTransition}
              >
                <Plus size={13} strokeWidth={3} />
              </motion.span>
            </span>
            {!collapsed && (
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base text-white">{playlist.title}</span>
                <span
                  className={cn(
                    "block truncate text-sm transition-colors duration-150",
                    merging ? "text-[color:var(--music-accent)]" : "text-white/60",
                  )}
                >
                  {mergeTitle ? `Merge into ${mergeTitle}` : `Playlist · ${songs(playlist.tracks.length)}`}
                </span>
              </span>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
