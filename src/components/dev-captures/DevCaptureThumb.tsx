import { useRef, useState, type MouseEvent } from "react";
import { Check, ImageOff, Play, Trash2 } from "@/components/icons/blade/icons";
import { startDevCaptureFileDrag } from "../../lib/devCaptureIpc";
import { formatRelativePlayed } from "../../lib/musicRelativeTime";
import { isDevCaptureClip, type DevCaptureEntry } from "../../lib/devCapturesTypes";
import { useSeenOnce } from "../../hooks/useSeenOnce";
import { formatBytes } from "../system-center/systemCenterData";
import { HoverMarqueeText } from "../music/HoverMarqueeText";
import { useDevCaptureThumbSrc } from "./useDevCaptureThumbSrc";

const DRAG_SLOP_PX = 6;

type Mods = { shiftKey: boolean; ctrlKey: boolean; metaKey: boolean };

type DevCaptureThumbProps = {
  entry: DevCaptureEntry;
  selected: boolean;
  onSelect: (name: string, mods: Mods) => void;
  onDelete: (name: string) => void;
  onOpen: (name: string, kind: "grid", el: Element) => void;
  onContextMenu: (name: string, e: MouseEvent) => void;
  selectedNames: string[];
};

function TileMedia({ entry, clip, src, missing }: { entry: DevCaptureEntry; clip: boolean; src: string | null; missing: boolean }) {
  const [loaded, setLoaded] = useState(false);
  if (missing) {
    return (
      <div className="flex h-full w-full items-center justify-center text-stone-600">
        <ImageOff size={22} aria-label="Missing on disk" />
      </div>
    );
  }
  return (
    <>
      {src ? (
        <img
          src={src}
          alt={entry.name}
          decoding="async"
          draggable={false}
          data-loaded={loaded || undefined}
          className="rf-capture-tile-img"
          onLoad={() => setLoaded(true)}
        />
      ) : null}
      {clip ? (
        <span className="pointer-events-none absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded-full bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-stone-100">
          <Play size={9} />
          Clip
        </span>
      ) : null}
    </>
  );
}

function metaLine(entry: DevCaptureEntry, missing: boolean): string {
  if (missing) return "Missing on disk";
  return `${formatBytes(entry.bytes)} · ${formatRelativePlayed(entry.modifiedMs)}`;
}

export function DevCaptureThumb({ entry, selected, onSelect, onDelete, onOpen, onContextMenu, selectedNames }: DevCaptureThumbProps) {
  const clip = isDevCaptureClip(entry.name);
  const [hovered, setHovered] = useState(false);
  const tileRef = useRef<HTMLDivElement>(null);
  const dragStartedRef = useRef(false);
  const pointerOriginRef = useRef<{ x: number; y: number } | null>(null);
  const seen = useSeenOnce(tileRef);
  const { src, missing } = useDevCaptureThumbSrc(entry, seen);

  const resetPointer = () => {
    pointerOriginRef.current = null;
    dragStartedRef.current = false;
  };

  const namesForDrag = () => (selectedNames.includes(entry.name) ? selectedNames : [entry.name]);

  return (
    <div
      ref={tileRef}
      data-rf-capture-name={entry.name}
      data-selected={selected || undefined}
      className="rf-capture-tile group relative cursor-pointer"
      tabIndex={0}
      aria-label={missing ? `${entry.name}, missing on disk` : entry.name}
      onKeyDown={(e) => {
        if (e.key !== "Enter" || e.target !== e.currentTarget) return;
        e.preventDefault();
        if (missing) onSelect(entry.name, { shiftKey: false, ctrlKey: true, metaKey: false });
        else onOpen(entry.name, "grid", e.currentTarget);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0 || (e.target as HTMLElement).closest("button")) return;
        pointerOriginRef.current = { x: e.clientX, y: e.clientY };
        dragStartedRef.current = false;
      }}
      onPointerMove={(e) => {
        if (dragStartedRef.current || !pointerOriginRef.current || missing) return;
        if (Math.hypot(e.clientX - pointerOriginRef.current.x, e.clientY - pointerOriginRef.current.y) < DRAG_SLOP_PX) return;
        dragStartedRef.current = true;
        void startDevCaptureFileDrag(namesForDrag()).catch((err) => console.error("[dev-captures] drag failed", err));
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onPointerUp={resetPointer}
      onPointerCancel={resetPointer}
      onClick={(e) => {
        if (dragStartedRef.current) return;
        const { shiftKey, ctrlKey, metaKey } = e;
        if (shiftKey || ctrlKey || metaKey || missing) onSelect(entry.name, { shiftKey, ctrlKey: ctrlKey || missing, metaKey });
        else onOpen(entry.name, "grid", e.currentTarget);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(entry.name, e);
      }}
    >
      <div className="rf-capture-tile-media">
        <TileMedia entry={entry} clip={clip} src={src} missing={missing} />
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label="Select"
          className="rf-capture-tile-check"
          onClick={(e) => {
            e.stopPropagation();
            onSelect(entry.name, { shiftKey: e.shiftKey, ctrlKey: true, metaKey: false });
          }}
        >
          <Check size={13} />
        </button>
        <button
          type="button"
          data-tooltip="Move to trash"
          aria-label="Move to trash"
          className="absolute right-1.5 top-1.5 z-[1] rounded-full bg-black/60 p-1 text-stone-200 opacity-0 transition-opacity hover:bg-red-500/30 hover:text-red-300 group-focus-within:opacity-100 group-hover:opacity-100"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(entry.name);
          }}
        >
          <Trash2 size={13} />
        </button>
      </div>
      <div className="px-1 pb-0.5 pt-2">
        <HoverMarqueeText text={entry.name} active={hovered} slow className="block text-[12px] font-medium text-stone-200" />
        <div className={`mt-0.5 text-[11px] ${missing ? "text-amber-300/80" : "text-stone-500"}`}>{metaLine(entry, missing)}</div>
      </div>
    </div>
  );
}
