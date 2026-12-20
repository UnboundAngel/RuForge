import { useMemo, useRef, useState, type MouseEvent } from "react";
import { Play, Trash2 } from "lucide-react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { startDevCaptureFileDrag } from "../../lib/devCaptureIpc";
import { isDevCaptureClip, type DevCaptureEntry } from "../../lib/devCapturesTypes";
import { HoverMarqueeText } from "../music/HoverMarqueeText";
import { useDevCaptureThumbSrc } from "./useDevCaptureThumbSrc";

const DRAG_SLOP_PX = 6;

type DevCaptureThumbProps = {
  entry: DevCaptureEntry;
  selected: boolean;
  onSelect: (name: string, mods: { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }) => void;
  onDelete: (name: string) => void;
  onOpen: (name: string, kind: "grid", el: Element) => void;
  onContextMenu: (name: string, e: MouseEvent) => void;
  selectedNames: string[];
};

export function DevCaptureThumb({
  entry,
  selected,
  onSelect,
  onDelete,
  onOpen,
  onContextMenu,
  selectedNames,
}: DevCaptureThumbProps) {
  const clip = isDevCaptureClip(entry.name);
  const [hovered, setHovered] = useState(false);
  const dragStartedRef = useRef(false);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);

  const imageSrc = useDevCaptureThumbSrc(entry, !clip);
  const clipSrc = useMemo(
    () => `${convertFileSrc(entry.path)}?v=${entry.modifiedMs}`,
    [entry.path, entry.modifiedMs],
  );

  const resetPointer = () => {
    pointerOriginRef.current = null;
    dragStartedRef.current = false;
  };

  const namesForDrag = () => {
    if (selectedNames.length > 0 && selectedNames.includes(entry.name)) {
      return selectedNames;
    }
    return [entry.name];
  };

  const ringClass = selected ? "ring-2 ring-[color:var(--accent)]" : "ring-1 ring-white/10";

  return (
    <div
      data-rf-capture-name={entry.name}
      className={`group relative aspect-video cursor-pointer overflow-hidden rounded-[var(--radius-input)] bg-stone-900 ${ringClass}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        const target = e.target as HTMLElement;
        if (target.closest("[data-rf-capture-trash]")) return;
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        dragStartedRef.current = false;
      }}
      onPointerMove={(e) => {
        if (dragStartedRef.current || !pointerOriginRef.current) return;
        const dx = e.clientX - pointerOriginRef.current.x;
        const dy = e.clientY - pointerOriginRef.current.y;
        if (Math.hypot(dx, dy) < DRAG_SLOP_PX) return;
        dragStartedRef.current = true;
        void startDevCaptureFileDrag(namesForDrag()).catch((err) => {
          console.error("[dev-captures] drag failed", err);
        });
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerUp={resetPointer}
      onPointerCancel={resetPointer}
      onClick={(e) => {
        if (dragStartedRef.current) return;
        const { shiftKey, ctrlKey, metaKey } = e;
        if (shiftKey || ctrlKey || metaKey) onSelect(entry.name, { shiftKey, ctrlKey, metaKey });
        else onOpen(entry.name, "grid", e.currentTarget);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(entry.name, e);
      }}
    >
      {clip ? (
        // #t seeks past the first frame, which is often still the page loading.
        <video src={`${clipSrc}#t=0.1`} muted preload="metadata" className="h-full w-full object-cover" />
      ) : imageSrc ? (
        <img src={imageSrc} alt={entry.name} className="h-full w-full object-cover" draggable={false} />
      ) : null}
      <button
        type="button"
        data-rf-capture-trash
        data-tooltip="Move to trash"
        aria-label="Move to trash"
        className="absolute right-1 top-1 z-10 rounded-md bg-black/60 p-1 text-stone-200 opacity-0 transition-opacity hover:bg-red-500/30 hover:text-red-300 group-hover:opacity-100"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onDelete(entry.name);
        }}
      >
        <Trash2 size={14} strokeWidth={2} />
      </button>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent px-2 py-1">
        <div className="flex items-center gap-1 text-[10px] font-medium text-stone-200">
          {clip ? <Play size={10} strokeWidth={2.5} fill="currentColor" className="shrink-0" aria-label="Clip" /> : null}
          <HoverMarqueeText text={entry.name} active={hovered} slow className="min-w-0 flex-1" />
        </div>
      </div>
    </div>
  );
}
