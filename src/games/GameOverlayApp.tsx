import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { listen } from "@tauri-apps/api/event";
import { syncRuforgeAccentCss, syncRuforgeVideoPalette } from "@/accentCss";
import { AppTooltipLayer } from "@/components/ui/TooltipLayer";
import type {
  GameOverlaySession,
  GameOverlayStatePayload,
} from "./lib/gameOverlayEvents";
import { GAME_OVERLAY_SESSION_EVENT } from "./lib/gameOverlayEvents";
import {
  closeGameOverlay,
  emitGameOverlayAction,
  fetchGameOverlaySession,
  listenGameOverlayState,
  setGameOverlayArrange,
} from "./lib/gameOverlayHost";
import {
  anyOverlayWidgetPinned,
  clampOverlayWidget,
  loadOverlayLayout,
  saveOverlayLayout,
  setOverlayWidgetPinned,
  type GameOverlayLayout,
  type OverlayWidgetId,
  type OverlayWidgetLayout,
} from "./lib/gameOverlayLayout";
import { GlanceBody } from "./overlay/GlanceBody";
import { OverlayWidget, type DragKind, type ResizeEdge } from "./overlay/OverlayWidget";
import { EmptyState, PanelIcon } from "./overlay/panelChrome";
import { PANEL_ICONS, iconBtn, rowBtn } from "./overlay/panelTokens";
import { loadMergedSettings } from "@/store/types";
import { cn } from "@/lib/utils";

const EMPTY: GameOverlayStatePayload = {
  nowPlaying: null,
  downloads: [],
  notifications: [],
  glance: { gameId: "", gameName: "", pinned: null, resources: [] },
  focusPanel: null,
  arrangeMode: true,
};

const SAVE_MS = 200;

type DragState = {
  id: OverlayWidgetId;
  kind: DragKind;
  edge?: ResizeEdge;
  startX: number;
  startY: number;
  origin: OverlayWidgetLayout;
};

function viewportSize() {
  return { width: window.innerWidth, height: window.innerHeight };
}

function applyDelta(
  origin: OverlayWidgetLayout,
  kind: DragKind,
  edge: ResizeEdge | undefined,
  dx: number,
  dy: number,
): OverlayWidgetLayout {
  if (kind === "move") {
    return { ...origin, x: origin.x + dx, y: origin.y + dy };
  }
  let { x, y, width, height } = origin;
  const e = edge ?? "se";
  if (e.includes("e")) width = origin.width + dx;
  if (e.includes("s")) height = origin.height + dy;
  if (e.includes("w")) {
    width = origin.width - dx;
    x = origin.x + dx;
  }
  if (e.includes("n")) {
    height = origin.height - dy;
    y = origin.y + dy;
  }
  return { ...origin, x, y, width, height };
}

export default function GameOverlayApp() {
  const [session, setSession] = useState<GameOverlaySession | null>(null);
  const [state, setState] = useState<GameOverlayStatePayload>(EMPTY);
  const [layout, setLayout] = useState<GameOverlayLayout>(() => loadOverlayLayout(viewportSize()));
  const layoutRef = useRef(layout);
  layoutRef.current = layout;
  const dragRef = useRef<DragState | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const arrangeMode = session?.arrangeMode ?? state.arrangeMode ?? true;

  useEffect(() => {
    document.documentElement.classList.add("ruforge-game-overlay-root");
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const root = document.getElementById("root");
    if (root) root.style.background = "transparent";
    const settings = loadMergedSettings();
    syncRuforgeAccentCss(
      typeof settings.accentColor === "string" ? settings.accentColor : "#9ad4b2",
    );
    syncRuforgeVideoPalette(settings.legacyVideoColors === true);
    return () => {
      document.documentElement.classList.remove("ruforge-game-overlay-root");
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void fetchGameOverlaySession().then((s) => {
      if (!cancelled && s) {
        setSession(s);
        if (s.accent) syncRuforgeAccentCss(s.accent);
      }
    });
    const unlistenState = listenGameOverlayState((next) => {
      if (!cancelled) setState(next);
    });
    const unlistenSession = listen<GameOverlaySession>(GAME_OVERLAY_SESSION_EVENT, (e) => {
      if (cancelled || !e.payload) return;
      setSession(e.payload);
      if (e.payload.accent) syncRuforgeAccentCss(e.payload.accent);
    });
    return () => {
      cancelled = true;
      void unlistenState.then((u) => u());
      void unlistenSession.then((u) => u());
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setLayout((prev) => {
        const vp = viewportSize();
        const next = { ...prev };
        for (const id of Object.keys(prev) as OverlayWidgetId[]) {
          next[id] = clampOverlayWidget(prev[id], vp);
        }
        layoutRef.current = next;
        return next;
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const persistSoon = useCallback(() => {
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      saveOverlayLayout(layoutRef.current);
    }, SAVE_MS);
  }, []);

  const close = useCallback(() => {
    saveOverlayLayout(layoutRef.current);
    void closeGameOverlay();
  }, []);

  // Same as the hotkey from arrange: pins stay (lock); no pins closes.
  const dismissArrange = useCallback(() => {
    saveOverlayLayout(layoutRef.current);
    if (anyOverlayWidgetPinned(layoutRef.current)) {
      void setGameOverlayArrange(false).catch((e) =>
        console.error("overlay lock failed", e),
      );
      return;
    }
    void closeGameOverlay();
  }, []);

  const arrangeModeRef = useRef(arrangeMode);
  arrangeModeRef.current = arrangeMode;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (arrangeModeRef.current) dismissArrange();
      else close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close, dismissArrange]);

  const onDragStart = useCallback(
    (id: OverlayWidgetId, kind: DragKind, edge: ResizeEdge | undefined, e: ReactPointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      dragRef.current = {
        id,
        kind,
        edge,
        startX: e.clientX,
        startY: e.clientY,
        origin: { ...layoutRef.current[id] },
      };
    },
    [],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag) return;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      const nextWidget = clampOverlayWidget(
        applyDelta(drag.origin, drag.kind, drag.edge, dx, dy),
        viewportSize(),
      );
      setLayout((prev) => {
        const next = { ...prev, [drag.id]: nextWidget };
        layoutRef.current = next;
        return next;
      });
    };
    const onUp = () => {
      if (!dragRef.current) return;
      dragRef.current = null;
      persistSoon();
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [persistSoon]);

  const togglePin = useCallback((id: OverlayWidgetId) => {
    setLayout((prev) => {
      const next = setOverlayWidgetPinned(prev, id, !prev[id].pinned);
      layoutRef.current = next;
      saveOverlayLayout(next);
      return next;
    });
  }, []);

  const focusGlance = session?.focusPanel === "glance" || state.focusPanel === "glance";
  const np = state.nowPlaying;
  const glance = state.glance;
  const hasGame = Boolean(glance?.gameId);

  return (
    <div
      className="relative h-screen w-screen overflow-hidden select-none"
      style={{ background: arrangeMode ? "rgba(0,0,0,0.42)" : "transparent" }}
      onMouseDown={(e) => {
        if (!arrangeMode) return;
        if (e.target === e.currentTarget) dismissArrange();
      }}
    >
      <AppTooltipLayer />

      <OverlayWidget
        id="nowPlaying"
        title="Now playing"
        icon={<PanelIcon name={PANEL_ICONS.nowPlaying} size={15} />}
        layout={layout.nowPlaying}
        arrangeMode={arrangeMode}
        onPin={() => togglePin("nowPlaying")}
        onDragStart={onDragStart}
      >
        {np ? (
          <div className="flex h-full min-h-0 flex-col justify-between gap-3 p-2.5">
            <div className="truncate text-[13px] font-semibold leading-snug text-stone-100">
              {np.title}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-tooltip="Seek back 10s"
                aria-label="Seek back 10s"
                className={iconBtn()}
                onClick={() => void emitGameOverlayAction({ type: "seekBy", delta: -10 })}
              >
                <PanelIcon name={PANEL_ICONS.seekBack} size={18} />
              </button>
              <button
                type="button"
                data-tooltip={np.paused ? "Play" : "Pause"}
                aria-label={np.paused ? "Play" : "Pause"}
                className={iconBtn("!bg-[color:color-mix(in_srgb,var(--accent)_18%,var(--rf-well-raised))] !text-[color:var(--accent)]")}
                onClick={() => void emitGameOverlayAction({ type: "togglePlay" })}
              >
                <PanelIcon name={np.paused ? PANEL_ICONS.play : PANEL_ICONS.pause} size={18} />
              </button>
              <button
                type="button"
                data-tooltip="Seek forward 10s"
                aria-label="Seek forward 10s"
                className={iconBtn()}
                onClick={() => void emitGameOverlayAction({ type: "seekBy", delta: 10 })}
              >
                <PanelIcon name={PANEL_ICONS.seekForward} size={18} />
              </button>
              {np.hasNext ? (
                <button
                  type="button"
                  data-tooltip="Next"
                  aria-label="Next"
                  className={iconBtn()}
                  onClick={() => void emitGameOverlayAction({ type: "skipNext" })}
                >
                  <PanelIcon name={PANEL_ICONS.next} size={18} />
                </button>
              ) : null}
            </div>
          </div>
        ) : (
          <EmptyState
            icon={<PanelIcon name={PANEL_ICONS.nowPlaying} size={22} />}
            label="Nothing playing"
          />
        )}
      </OverlayWidget>

      <OverlayWidget
        id="downloads"
        title="Downloads"
        icon={<PanelIcon name={PANEL_ICONS.downloads} size={15} />}
        layout={layout.downloads}
        arrangeMode={arrangeMode}
        onPin={() => togglePin("downloads")}
        onDragStart={onDragStart}
      >
        {state.downloads.length > 0 ? (
          <ul className="flex max-h-full flex-col gap-1.5 overflow-y-auto p-2.5 rf-scrollbar">
            {state.downloads.map((job) => (
              <li key={job.id}>
                <button
                  type="button"
                  className={rowBtn()}
                  data-tooltip="Open Downloads"
                  onClick={() => void emitGameOverlayAction({ type: "openDownloads" })}
                >
                  <div className="truncate text-[12px] font-semibold text-stone-100">{job.title}</div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-[color:var(--rf-field)]">
                    <div
                      className="h-full rounded-full bg-[color:var(--accent)]"
                      style={{
                        width: `${Math.max(0, Math.min(100, job.percent ?? 0))}%`,
                      }}
                    />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<PanelIcon name={PANEL_ICONS.downloads} size={22} />}
            label="No downloads"
          />
        )}
      </OverlayWidget>

      <OverlayWidget
        id="notifications"
        title="Notifications"
        icon={<PanelIcon name={PANEL_ICONS.notifications} size={15} />}
        layout={layout.notifications}
        arrangeMode={arrangeMode}
        onPin={() => togglePin("notifications")}
        onDragStart={onDragStart}
      >
        {state.notifications.length > 0 ? (
          <ul className="flex max-h-full flex-col gap-1.5 overflow-y-auto p-2.5 rf-scrollbar">
            {state.notifications.map((n) => (
              <li
                key={n.id}
                className={cn(
                  "rounded-[12px] px-2.5 py-2",
                  n.read
                    ? "text-stone-500"
                    : "bg-[color:var(--rf-well-raised)] text-stone-100",
                )}
              >
                <div className="truncate text-[12px] font-semibold">{n.title}</div>
                {n.subtitle ? (
                  <div className="mt-0.5 truncate text-[11px] text-stone-500">{n.subtitle}</div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            icon={<PanelIcon name={PANEL_ICONS.notifications} size={22} />}
            label="No notifications"
          />
        )}
      </OverlayWidget>

      <OverlayWidget
        id="glance"
        title="Glance"
        icon={<PanelIcon name={PANEL_ICONS.glance} size={15} />}
        layout={layout.glance}
        arrangeMode={arrangeMode}
        highlight={focusGlance}
        onPin={() => togglePin("glance")}
        onDragStart={onDragStart}
      >
        <GlanceBody glance={glance} hasGame={hasGame} />
      </OverlayWidget>
    </div>
  );
}
