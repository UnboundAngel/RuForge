import { useState, type DragEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { Pin, Volume2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { HoverMarqueeText } from "../HoverMarqueeText";
import {
  LIBRARY_ROW_ACTIVE,
  LIBRARY_ROW_DROPPING,
  LIBRARY_ROW_HOVER,
  LIBRARY_ROW_MENU_OPEN,
} from "../musicNavStyles";

type Props = {
  collapsed?: boolean;
  title: string;
  /** Full second line, kind included ("Playlist · 12 songs"). */
  subtitle: string;
  cover: ReactNode;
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

/** One Your Library entry: a full row in the panel, a bare cover with a tooltip in the collapsed rail. */
export function LibraryRow({
  collapsed = false,
  title,
  subtitle,
  cover,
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
}: Props) {
  const [hovered, setHovered] = useState(false);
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

  if (collapsed) {
    return (
      <button
        type="button"
        {...events}
        className={cn("rf-music-tooltip-anchor p-1.5 shrink-0", surface)}
        aria-label={title}
        data-tooltip={`${title} · ${subtitle}`}
      >
        <span className="block overflow-hidden rounded-md">{cover}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      {...events}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={cn("flex items-center gap-3 w-full p-2 text-left", surface)}
    >
      <span className="shrink-0 overflow-hidden rounded-md">{cover}</span>
      <span className="min-w-0 flex-1">
        <HoverMarqueeText
          text={title}
          active={hovered}
          className={cn("text-base", playing ? "text-[color:var(--music-accent)]" : "text-white")}
        />
        <span className="flex items-center gap-1.5 min-w-0 text-sm text-white/60">
          {pinned && <Pin size={13} className="shrink-0 rotate-45 fill-current text-[color:var(--music-accent)]" />}
          <span className="truncate">{subtitle}</span>
        </span>
      </span>
      {playing && <Volume2 size={16} className="shrink-0 text-[color:var(--music-accent)]" aria-label="Now playing" />}
    </button>
  );
}
