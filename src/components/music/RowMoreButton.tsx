import type { MouseEvent } from "react";
import { Ellipsis } from "@/components/icons/blade/icons";

export function RowMoreButton({ menuOpen, onOpen }: { menuOpen?: boolean; onOpen: (e: MouseEvent) => void }) {
  return (
    <button
      type="button"
      className={`shrink-0 w-7 h-7 flex items-center justify-center rounded-full border-0 bg-transparent transition-opacity duration-100 ${menuOpen ? "opacity-100" : "opacity-0 group-hover/row:opacity-100"}`}
      style={{ color: "var(--music-text-muted)" }}
      onClick={(e) => { e.stopPropagation(); onOpen(e); }}
      aria-label="More options"
    >
      <Ellipsis size={15} />
    </button>
  );
}
