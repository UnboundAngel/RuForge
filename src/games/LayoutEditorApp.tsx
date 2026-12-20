import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Ghost, X } from "lucide-react";
import { syncRuforgeAccentCss } from "@/accentCss";
import {
  clampPreviewRect,
  LAYOUT_EDITOR_MIN_HEIGHT,
  LAYOUT_EDITOR_MIN_WIDTH,
  LAYOUT_EDITOR_MONITOR,
  layoutFromPreviewRect,
  layoutPreviewRect,
  nearestCorner,
  type GameCorner,
  type GameLayout,
  type Rect,
} from "./lib/games";
import type { LayoutEditorSession } from "./lib/layoutEditorEvents";
import { cn } from "@/lib/utils";

const CORNER_LABELS: Record<GameCorner, string> = {
  tl: "Top left",
  tr: "Top right",
  bl: "Bottom left",
  br: "Bottom right",
};

type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

type DragMode =
  | { kind: "move"; pointerId: number; grabX: number; grabY: number }
  | { kind: "resize"; pointerId: number; edge: ResizeEdge; start: Rect; originX: number; originY: number };

function DottedCorner({
  corner,
  active,
}: {
  corner: GameCorner;
  active: boolean;
}) {
  const pos =
    corner === "tl"
      ? "left-4 top-4"
      : corner === "tr"
        ? "right-4 top-4"
        : corner === "bl"
          ? "bottom-4 left-4"
          : "bottom-4 right-4";
  const round =
    corner === "tl"
      ? "rounded-tl-[14px]"
      : corner === "tr"
        ? "rounded-tr-[14px]"
        : corner === "bl"
          ? "rounded-bl-[14px]"
          : "rounded-br-[14px]";
  const borders =
    corner === "tl"
      ? "border-l border-t"
      : corner === "tr"
        ? "border-r border-t"
        : corner === "bl"
          ? "border-l border-b"
          : "border-r border-b";
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute h-11 w-11 transition-colors duration-150",
        pos,
        round,
        borders,
        "border-dashed",
        active ? "border-[color:var(--accent)]/80" : "border-white/35",
      )}
    />
  );
}

export default function LayoutEditorApp() {
  const [session, setSession] = useState<LayoutEditorSession | null>(null);
  const [draft, setDraft] = useState<GameLayout | null>(null);
  const [monitor, setMonitor] = useState(LAYOUT_EDITOR_MONITOR);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0 });
  const [box, setBox] = useState<Rect | null>(null);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const draftRef = useRef<GameLayout | null>(null);
  draftRef.current = draft;
  const monitorRef = useRef(monitor);
  monitorRef.current = monitor;
  const boxRef = useRef<Rect | null>(null);
  boxRef.current = box;
  const dragRef = useRef<DragMode | null>(null);
  const finishingRef = useRef(false);

  useEffect(() => {
    document.documentElement.classList.add("ruforge-layout-editor-root");
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const root = document.getElementById("root");
    if (root) root.style.background = "transparent";
    return () => {
      document.documentElement.classList.remove("ruforge-layout-editor-root");
    };
  }, []);

  useEffect(() => {
    let alive = true;
    void invoke<LayoutEditorSession>("layout_editor_session")
      .then((s) => {
        if (!alive) return;
        setSession(s);
        setDraft(s.layout);
        if (s.accent) syncRuforgeAccentCss(s.accent);
      })
      .catch((e) => console.error("layout editor session failed", e));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const w = window.screen.width;
    const h = window.screen.height;
    if (w > 0 && h > 0) setMonitor({ width: w, height: h });
  }, []);

  const commitBox = useCallback((next: Rect) => {
    const stage = stageRef.current;
    const opacity = draftRef.current?.opacity ?? 0.7;
    if (!stage) {
      setBox(next);
      return;
    }
    const size = { width: stage.clientWidth, height: stage.clientHeight };
    const layout = layoutFromPreviewRect(next, size, monitorRef.current, opacity);
    draftRef.current = layout;
    setDraft(layout);
    setBox(next);
  }, []);

  const finish = useCallback(async (layout: GameLayout | null) => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    try {
      await invoke("layout_editor_finish", { layout });
    } catch (e) {
      console.error("layout editor finish failed", e);
      finishingRef.current = false;
    }
  }, []);

  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el || !draft) return;
    const sync = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      setStageSize({ width, height });
      if (width < 1 || height < 1 || dragRef.current) return;
      setBox(layoutPreviewRect(draftRef.current!, { width, height }, monitorRef.current));
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [draft, monitor]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") void finish(null);
      if (e.key === "Enter" && draftRef.current) void finish(draftRef.current);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [finish]);

  const onMoveDown = (e: React.PointerEvent) => {
    if (!box || e.button !== 0) return;
    const stage = stageRef.current?.getBoundingClientRect();
    if (!stage) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "move",
      pointerId: e.pointerId,
      grabX: e.clientX - stage.left - box.x,
      grabY: e.clientY - stage.top - box.y,
    };
    setDragging(true);
  };

  const onResizeDown = (edge: ResizeEdge) => (e: React.PointerEvent) => {
    if (!box || e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      kind: "resize",
      pointerId: e.pointerId,
      edge,
      start: box,
      originX: e.clientX,
      originY: e.clientY,
    };
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    const stageEl = stageRef.current;
    if (!drag || drag.pointerId !== e.pointerId || !stageEl) return;
    const stage = stageEl.getBoundingClientRect();
    const bounds = { width: stage.width, height: stage.height };

    if (drag.kind === "move") {
      commitBox(
        clampPreviewRect(
          {
            x: e.clientX - stage.left - drag.grabX,
            y: e.clientY - stage.top - drag.grabY,
            width: boxRef.current?.width ?? LAYOUT_EDITOR_MIN_WIDTH,
            height: boxRef.current?.height ?? LAYOUT_EDITOR_MIN_HEIGHT,
          },
          bounds,
        ),
      );
      return;
    }

    const dx = e.clientX - drag.originX;
    const dy = e.clientY - drag.originY;
    let { x, y, width, height } = drag.start;
    const { edge } = drag;
    if (edge.includes("e")) width = drag.start.width + dx;
    if (edge.includes("s")) height = drag.start.height + dy;
    if (edge.includes("w")) {
      width = drag.start.width - dx;
      x = drag.start.x + dx;
    }
    if (edge.includes("n")) {
      height = drag.start.height - dy;
      y = drag.start.y + dy;
    }
    // Keep the anchored opposite edge when under min size.
    if (width < LAYOUT_EDITOR_MIN_WIDTH) {
      if (edge.includes("w")) x = drag.start.x + drag.start.width - LAYOUT_EDITOR_MIN_WIDTH;
      width = LAYOUT_EDITOR_MIN_WIDTH;
    }
    if (height < LAYOUT_EDITOR_MIN_HEIGHT) {
      if (edge.includes("n")) y = drag.start.y + drag.start.height - LAYOUT_EDITOR_MIN_HEIGHT;
      height = LAYOUT_EDITOR_MIN_HEIGHT;
    }
    commitBox(clampPreviewRect({ x, y, width, height }, bounds));
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    dragRef.current = null;
    setDragging(false);
  };

  if (!session || !draft) {
    return <div className="h-screen w-screen bg-transparent" />;
  }

  const liveCorner =
    box && stageSize.width > 0
      ? nearestCorner(box, { x: 0, y: 0, width: stageSize.width, height: stageSize.height })
      : draft.corner;

  const resizeHandles: { edge: ResizeEdge; className: string; cursor: string }[] = [
    { edge: "n", className: "left-3 right-3 top-0 h-2 -translate-y-1/2", cursor: "ns-resize" },
    { edge: "s", className: "left-3 right-3 bottom-0 h-2 translate-y-1/2", cursor: "ns-resize" },
    { edge: "e", className: "top-3 bottom-3 right-0 w-2 translate-x-1/2", cursor: "ew-resize" },
    { edge: "w", className: "top-3 bottom-3 left-0 w-2 -translate-x-1/2", cursor: "ew-resize" },
    { edge: "nw", className: "left-0 top-0 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2", cursor: "nwse-resize" },
    { edge: "ne", className: "right-0 top-0 h-3.5 w-3.5 translate-x-1/2 -translate-y-1/2", cursor: "nesw-resize" },
    { edge: "sw", className: "left-0 bottom-0 h-3.5 w-3.5 -translate-x-1/2 translate-y-1/2", cursor: "nesw-resize" },
    { edge: "se", className: "right-0 bottom-0 h-3.5 w-3.5 translate-x-1/2 translate-y-1/2", cursor: "nwse-resize" },
  ];

  return (
    <div
      className="relative h-screen w-screen select-none overflow-hidden text-stone-50"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Dim wash — desktop / game stays visible underneath, Discord-style. */}
      <div ref={stageRef} className="absolute inset-0 bg-black/45">
        {(["tl", "tr", "bl", "br"] as const).map((c) => (
          <DottedCorner key={c} corner={c} active={liveCorner === c} />
        ))}

        {box ? (
          <div
            className={cn(
              "absolute overflow-visible rounded-[16px]",
              dragging ? "cursor-grabbing" : "cursor-grab",
            )}
            style={{
              left: box.x,
              top: box.y,
              width: box.width,
              height: box.height,
            }}
          >
            <div
              className="absolute inset-0 overflow-hidden rounded-[16px] shadow-[0_18px_48px_rgba(0,0,0,0.45)] ring-1 ring-white/18"
              style={{ opacity: draft.opacity }}
              onPointerDown={onMoveDown}
            >
              <div
                className="absolute inset-0"
                style={{
                  background:
                    "linear-gradient(145deg, color-mix(in srgb, var(--accent) 52%, #1b1514) 0%, #0c0b0a 50%, color-mix(in srgb, var(--accent) 26%, #141110) 100%)",
                }}
              />
              <div
                aria-hidden
                className="absolute inset-0 opacity-30"
                style={{
                  background:
                    "radial-gradient(120% 80% at 18% 12%, rgba(255,255,255,0.2), transparent 55%)",
                }}
              />
              <div
                aria-hidden
                className="absolute left-1/2 top-2 grid -translate-x-1/2 grid-cols-3 gap-[3px] rounded-full bg-black/45 px-2.5 py-1.5"
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className="h-[3px] w-[3px] rounded-full bg-white/55" />
                ))}
              </div>
              <div className="absolute right-2.5 top-2.5 flex items-center gap-1 rounded-full bg-black/55 py-1 pl-2 pr-2.5">
                <Ghost size={12} strokeWidth={2.5} aria-hidden />
                <span className="text-[10px] font-black uppercase tracking-widest text-white/90">Ghost</span>
              </div>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent px-3 pb-2.5 pt-8">
                <p className="truncate text-[12px] font-semibold text-white/90">
                  {draft.width} × {draft.height}
                </p>
              </div>
            </div>

            {resizeHandles.map((h) => (
              <div
                key={h.edge}
                onPointerDown={onResizeDown(h.edge)}
                className={cn("absolute z-10 touch-none", h.className)}
                style={{ cursor: h.cursor }}
              />
            ))}
          </div>
        ) : null}
      </div>

      {/* Floating chrome cards — not a full black slab. */}
      <div className="pointer-events-none absolute left-5 top-5 max-w-[min(420px,calc(100vw-10rem))] rounded-[18px] bg-[#1e1f22]/92 px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.4)] ring-1 ring-white/10 backdrop-blur-md">
        <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-white/40">Mini player layout</p>
        <h1 className="mt-1 truncate text-[18px] font-semibold tracking-tight text-white">{session.gameName}</h1>
        <p className="mt-1 text-[12px] text-white/50">
          {CORNER_LABELS[liveCorner]} · {draft.width} × {draft.height} · {Math.round(draft.opacity * 100)}%
        </p>
      </div>

      <div className="pointer-events-auto absolute right-5 top-5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => void finish(draft)}
          className="rounded-[12px] bg-[color:var(--accent)] px-4 py-2.5 text-[12px] font-bold uppercase tracking-wider text-[color:var(--rf-on-accent)] shadow-[0_10px_28px_rgba(0,0,0,0.35)] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
        >
          Save
        </button>
        <button
          type="button"
          onClick={() => void finish(null)}
          className="flex items-center gap-2 rounded-full bg-[#1e1f22]/92 py-2 pl-2.5 pr-3.5 text-[12px] font-semibold text-white/80 shadow-[0_10px_28px_rgba(0,0,0,0.35)] ring-1 ring-white/10 backdrop-blur-md transition-colors hover:bg-[#2b2d31] hover:text-white"
          aria-label="Close"
        >
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10">
            <X size={14} strokeWidth={2.5} aria-hidden />
          </span>
          Close
          <span className="text-white/40">(Esc)</span>
        </button>
      </div>

      <p className="pointer-events-none absolute inset-x-0 bottom-5 text-center text-[12px] font-medium text-white/45">
        Drag anywhere · resize from the edges · Enter saves
      </p>
    </div>
  );
}
