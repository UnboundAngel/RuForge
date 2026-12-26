import { memo, useState } from "react";
import { Loader2, Undo2, Video } from "@/components/icons/blade/icons";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { motion } from "framer-motion";
import { cn } from "../../lib/utils";
import { HoverMarqueeText } from "../music/HoverMarqueeText";
import { formatStorageSize } from "../../formatStorageSize";
import type { RecentlyDeletedEntry } from "../../lib/recentlyDeleted";

export type BusyKind = "restore" | "forget";

import { EASE } from "./vaultEase";

function formatDeletedTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const ageMs = Date.now() - d.getTime();
  if (ageMs < 2 * 86_400_000) {
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  }
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export const VaultCard = memo(function VaultCard({
  index,
  entry,
  selected,
  busyKind,
  locked,
  onSelect,
  onRestore,
}: {
  index: number;
  entry: RecentlyDeletedEntry;
  selected: boolean;
  busyKind: BusyKind | null;
  locked: boolean;
  onSelect: (id: string) => void;
  onRestore: (entry: RecentlyDeletedEntry) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const restoring = busyKind === "restore";
  const gone = !entry.recoverable;

  return (
    <motion.div
      layout
      role="option"
      tabIndex={locked ? -1 : 0}
      aria-selected={selected}
      aria-disabled={locked}
      onClick={() => !locked && onSelect(entry.id)}
      onDoubleClick={() => !locked && !gone && onRestore(entry)}
      onKeyDown={(e) => {
        if (locked) return;
        if (e.key === "Enter" && !gone) onRestore(entry);
        else if (e.key === " ") {
          e.preventDefault();
          onSelect(entry.id);
        }
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.94, transition: { duration: 0.2, ease: EASE } }}
      transition={{
        duration: 0.3,
        ease: EASE,
        delay: Math.min(index, 8) * 0.04,
        layout: { duration: 0.28, ease: EASE },
      }}
      className={cn(
        "group flex min-w-0 cursor-pointer flex-col gap-2 rounded-xl p-1.5 outline-none transition-colors duration-150 focus-visible:bg-white/[0.06]",
        selected ? "bg-[color:var(--rf-field-raised)]" : "hover:bg-white/[0.04]",
        locked && "pointer-events-none",
      )}
    >
      <div
        className={cn(
          "relative aspect-video w-full overflow-hidden rounded-lg bg-[color:var(--rf-field)] transition-opacity duration-150",
          restoring && "opacity-60",
        )}
      >
        <FallbackImg
          src={entry.previewPath}
          local
          loading="lazy"
          decoding="async"
          className={cn("h-full w-full object-cover", gone && "opacity-40 grayscale")}
          fallback={<Video size={20} className="absolute inset-0 m-auto text-stone-600" aria-hidden />}
        />
        {entry.sizeBytes ? (
          <span className="absolute bottom-1.5 right-1.5 rounded bg-black/70 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-stone-100">
            {formatStorageSize(entry.sizeBytes)}
          </span>
        ) : null}
        {!gone ? (
          <div
            className={cn(
              "absolute inset-0 flex items-center justify-center bg-black/45 transition-opacity duration-150",
              hovered || restoring ? "opacity-100" : "opacity-0",
            )}
          >
            <button
              type="button"
              tabIndex={-1}
              data-tooltip="Restore"
              aria-label={`Restore ${entry.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onRestore(entry);
              }}
              onDoubleClick={(e) => e.stopPropagation()}
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--accent)] text-[color:var(--rf-on-accent)] transition-[scale,filter] duration-150 hover:brightness-110 active:scale-95"
            >
              {restoring ? (
                <Loader2 size={15} className="animate-spin" aria-hidden />
              ) : (
                <Undo2 size={15} aria-hidden />
              )}
            </button>
          </div>
        ) : null}
      </div>
      <div className="min-w-0 px-0.5 pb-0.5">
        <HoverMarqueeText
          text={entry.title}
          active={hovered}
          className={cn("text-[13px] font-medium", gone ? "text-stone-500" : "text-stone-100")}
        />
        <p className="mt-0.5 truncate text-[11px] tabular-nums text-stone-500">
          {formatDeletedTime(entry.deletedAt)}
        </p>
      </div>
    </motion.div>
  );
});
