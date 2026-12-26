import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { titlebarIconButtonClass } from "@/components/titlebarButtonClasses";
import { cn } from "@/lib/utils";
import type { OverlayWidgetId, OverlayWidgetLayout } from "../lib/gameOverlayLayout";
import { PanelIcon } from "./panelChrome";
import { PANEL_ICONS, pinIcon } from "./panelTokens";

export type DragKind = "move" | "resize";
export type ResizeEdge = "e" | "s" | "se" | "w" | "n" | "ne" | "sw" | "nw";

export function OverlayWidget({
  id,
  title,
  icon,
  layout,
  arrangeMode,
  highlight,
  children,
  onPin,
  onDragStart,
}: {
  id: OverlayWidgetId;
  title: string;
  icon: ReactNode;
  layout: OverlayWidgetLayout;
  arrangeMode: boolean;
  highlight?: boolean;
  children: ReactNode;
  onPin: () => void;
  onDragStart: (id: OverlayWidgetId, kind: DragKind, edge: ResizeEdge | undefined, e: ReactPointerEvent) => void;
}) {
  if (!arrangeMode && !layout.pinned) return null;

  return (
    <section
      className={cn(
        "absolute flex flex-col overflow-hidden rounded-[18px] bg-[color:var(--rf-bezel)] p-[5px] text-stone-100",
        arrangeMode &&
          "outline outline-2 outline-dashed outline-[color:color-mix(in_srgb,var(--accent)_50%,transparent)]",
        highlight && arrangeMode && "outline-[color:var(--accent)]",
        layout.pinned && !arrangeMode && "outline outline-1 outline-[color:color-mix(in_srgb,var(--accent)_28%,transparent)]",
      )}
      style={{
        left: layout.x,
        top: layout.y,
        width: layout.width,
        height: layout.height,
      }}
      data-overlay-widget={id}
    >
      <div
        className={cn(
          "flex h-8 shrink-0 items-center gap-1.5 px-1.5 pb-1",
          arrangeMode && "cursor-grab active:cursor-grabbing",
        )}
        onPointerDown={(e) => {
          if (!arrangeMode) return;
          if ((e.target as HTMLElement).closest("button")) return;
          onDragStart(id, "move", undefined, e);
        }}
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-[8px] bg-[color:var(--rf-well)] text-stone-300 leading-none">
          {icon}
        </span>
        <div className="min-w-0 flex-1 truncate px-0.5 text-[12px] font-semibold tracking-tight text-stone-200">
          {title}
        </div>
        {arrangeMode ? (
          <button
            type="button"
            data-tooltip={layout.pinned ? "Unpin (hide when locked)" : "Pin (keep while playing)"}
            aria-label={layout.pinned ? "Unpin" : "Pin"}
            className={`${titlebarIconButtonClass} !grid !h-7 !w-7 place-items-center !text-stone-400 leading-none`}
            onClick={(e) => {
              e.stopPropagation();
              onPin();
            }}
          >
            <PanelIcon
              name={pinIcon(layout.pinned)}
              size={16}
              className={layout.pinned ? "text-[color:var(--accent)]" : undefined}
            />
          </button>
        ) : layout.pinned ? (
          <span className="grid h-7 w-7 place-items-center text-[color:var(--accent)] leading-none" aria-hidden>
            <PanelIcon name={PANEL_ICONS.pinFilled} size={15} />
          </span>
        ) : null}
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden rounded-[13px] bg-[color:var(--rf-well)]">
        <div className="absolute inset-0 min-h-0 overflow-hidden">{children}</div>
      </div>

      {arrangeMode ? (
        <>
          {(
            [
              ["n", "absolute left-3 right-3 top-0 h-1.5 cursor-ns-resize"],
              ["s", "absolute bottom-0 left-3 right-3 h-1.5 cursor-ns-resize"],
              ["e", "absolute bottom-3 right-0 top-3 w-1.5 cursor-ew-resize"],
              ["w", "absolute bottom-3 left-0 top-3 w-1.5 cursor-ew-resize"],
              ["ne", "absolute right-0 top-0 h-3.5 w-3.5 cursor-nesw-resize"],
              ["nw", "absolute left-0 top-0 h-3.5 w-3.5 cursor-nwse-resize"],
              ["se", "absolute bottom-0 right-0 h-3.5 w-3.5 cursor-nwse-resize"],
              ["sw", "absolute bottom-0 left-0 h-3.5 w-3.5 cursor-nesw-resize"],
            ] as const
          ).map(([edge, className]) => (
            <div
              key={edge}
              className={className}
              onPointerDown={(e) => onDragStart(id, "resize", edge, e)}
              aria-hidden
            />
          ))}
        </>
      ) : null}
    </section>
  );
}
