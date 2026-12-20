import type { DragEvent, MouseEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";
import {
  LIBRARY_ROW_ACTIVE,
  LIBRARY_ROW_DROPPING,
  LIBRARY_ROW_HOVER,
  LIBRARY_ROW_MENU_OPEN,
} from "../musicNavStyles";
import type { LibraryView } from "../musicLibrarySidebar";
import {
  BannerEntry,
  CompactEntry,
  ListEntry,
  RailEntry,
  WallEntry,
  type LibraryEntryLook,
} from "./LibraryViewRows";

type Props = Omit<LibraryEntryLook, "lit" | "round" | "pinned" | "playing"> & {
  view: LibraryView;
  collapsed?: boolean;
  round?: boolean;
  pinned?: boolean;
  active: boolean;
  playing?: boolean;
  dropping?: boolean;
  /** This row is being dragged: it stays as a dim placeholder where it will land. */
  dragging?: boolean;
  menuOpen?: boolean;
  onClick: () => void;
  onContextMenu?: (e: MouseEvent) => void;
  /** Marks the row as a music drop zone (from useMusicDropTarget). */
  dropAttrs?: Record<string, string>;
  /** Makes the row pointer-draggable (Your Library reorder and merge). */
  onPointerDown?: (e: PointerEvent) => void;
};

const ENTRIES: Record<LibraryView, typeof ListEntry> = {
  list: ListEntry,
  compact: CompactEntry,
  wall: WallEntry,
  banners: BannerEntry,
};

/** One Your Library entry in the chosen view, or that view's cover-only form in the collapsed rail. */
export function LibraryRow({
  view,
  collapsed = false,
  round = false,
  pinned = false,
  active,
  playing = false,
  dropping = false,
  dragging = false,
  menuOpen = false,
  onClick,
  onContextMenu,
  dropAttrs,
  onPointerDown,
  ...look
}: Props) {
  const surface = cn(
    "relative rounded-md transition-[background-color,opacity] duration-200",
    dragging && "opacity-25",
    onPointerDown && "select-none",
    dropping
      ? LIBRARY_ROW_DROPPING
      : active
        ? LIBRARY_ROW_ACTIVE
        : menuOpen
          ? LIBRARY_ROW_MENU_OPEN
          : LIBRARY_ROW_HOVER,
  );
  const events = {
    onClick,
    onContextMenu,
    onPointerDown,
    ...dropAttrs,
    // Cover images would start a native image drag and steal the pointer.
    onDragStart: onPointerDown ? (e: DragEvent) => e.preventDefault() : undefined,
  };

  const entry = {
    ...look,
    round,
    pinned,
    playing,
    lit: dropping || active || menuOpen,
    surface,
    events,
  };
  if (collapsed) return <RailEntry view={view} {...entry} />;
  const Entry = ENTRIES[view];
  return <Entry {...entry} />;
}
