import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import {
  currentMonitor,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { Circle, Ghost, X } from "lucide-react";
import { WindowResizeEdges } from "@/components/window/WindowResizeEdges";
import { titlebarIconButtonClass } from "@/components/titlebarButtonClasses";
import { AppTooltipLayer } from "@/components/ui/TooltipLayer";
import { syncRuforgeAccentCss } from "@/accentCss";
import {
  GLANCE_POPOUT_SESSION_EVENT,
  glancePopoutSessionHasPage,
  type GlancePopoutSession,
} from "./lib/glancePopoutEvents";
import {
  fetchGlancePopoutSession,
  saveGlanceLayout,
} from "./lib/glancePopoutHost";
import {
  GLANCE_POPOUT_STRIP_PX,
  glanceLayoutFromWindow,
  nextGlancePopoutOpacity,
} from "./lib/glancePopoutLayout";
import { arrangeGhostDecision } from "./lib/gameOverlayGate";
import { listenGameOverlayArrange } from "./lib/gameOverlayHost";
import { loadMergedSettings } from "@/store/types";

const GLANCE_ESCAPE_EVENT = "glance-escape";
const GLANCE_LOADED_EVENT = "glance-loaded";
const SAVE_DEBOUNCE_MS = 400;

export default function GlancePopoutApp() {
  const [session, setSession] = useState<GlancePopoutSession | null>(null);
  const [ghosted, setGhosted] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [ready, setReady] = useState(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const opacityRef = useRef(opacity);
  opacityRef.current = opacity;
  const ghostedRef = useRef(ghosted);
  ghostedRef.current = ghosted;
  const saveTimerRef = useRef<number | null>(null);
  const urlRef = useRef<string | null>(null);
  const arrangeGhostSnapshotRef = useRef(false);
  const arrangeActiveRef = useRef(false);

  useEffect(() => {
    document.documentElement.classList.add("ruforge-glance-popout-root");
    const settings = loadMergedSettings();
    syncRuforgeAccentCss(
      typeof settings.accentColor === "string" ? settings.accentColor : "#9ad4b2",
    );
    return () => {
      document.documentElement.classList.remove("ruforge-glance-popout-root");
    };
  }, []);

  const placePage = useCallback(async (stripHidden: boolean) => {
    const win = getCurrentWindow();
    const [inner, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
    const logicalW = inner.width / scale;
    const logicalH = inner.height / scale;
    const top = stripHidden ? 0 : GLANCE_POPOUT_STRIP_PX;
    const height = Math.max(1, logicalH - top);
    await invoke("glance_popout_page_place", {
      x: 0,
      y: top,
      width: logicalW,
      height,
      radius: 0,
    }).catch(() => undefined);
  }, []);

  const openPage = useCallback(
    async (url: string, accent: string) => {
      const win = getCurrentWindow();
      const [inner, scale] = await Promise.all([win.innerSize(), win.scaleFactor()]);
      const logicalW = Math.max(1, inner.width / scale);
      const logicalH = Math.max(1, inner.height / scale - GLANCE_POPOUT_STRIP_PX);
      await invoke("glance_popout_page_open", {
        url,
        width: logicalW,
        height: logicalH,
        accent,
      });
      urlRef.current = url;
    },
    [],
  );

  const closePage = useCallback(async () => {
    await invoke("glance_popout_page_close").catch(() => undefined);
    urlRef.current = null;
    setReady(false);
  }, []);

  const applySession = useCallback(
    async (s: GlancePopoutSession) => {
      setSession(s);
      setOpacity(s.opacity);
      syncRuforgeAccentCss(s.accent);
      if (!glancePopoutSessionHasPage(s)) {
        await closePage();
        return;
      }
      if (s.url === urlRef.current) return;
      try {
        await openPage(s.url, s.accent);
        await placePage(ghostedRef.current);
        setReady(true);
      } catch (e) {
        console.error("glance popout page open failed", e);
      }
    },
    [closePage, openPage, placePage],
  );

  useEffect(() => {
    let cancelled = false;
    let unlistenLoaded: (() => void) | undefined;
    void (async () => {
      const s = await fetchGlancePopoutSession();
      if (!s || cancelled) return;
      try {
        unlistenLoaded = await listen(GLANCE_LOADED_EVENT, () => {
          if (!cancelled) setReady(true);
        });
        await applySession(s);
      } catch (e) {
        console.error("glance popout page open failed", e);
      }
    })();
    return () => {
      cancelled = true;
      unlistenLoaded?.();
    };
  }, [applySession]);

  // Pin changes: main updates Rust session and emits an empty ping; we pull (no localStorage).
  useEffect(() => {
    const unlisten = listen(GLANCE_POPOUT_SESSION_EVENT, () => {
      void fetchGlancePopoutSession().then((s) => {
        if (s) void applySession(s);
      });
    });
    return () => void unlisten.then((u) => u());
  }, [applySession]);

  const persistLayout = useCallback(async () => {
    const s = sessionRef.current;
    if (!s) return;
    const win = getCurrentWindow();
    const [pos, outer, inner, scale, monitor] = await Promise.all([
      win.outerPosition(),
      win.outerSize(),
      win.innerSize(),
      win.scaleFactor(),
      currentMonitor(),
    ]);
    if (!monitor) return;
    const layout = glanceLayoutFromWindow(
      { x: pos.x, y: pos.y, width: outer.width, height: outer.height },
      { width: inner.width, height: inner.height },
      {
        x: monitor.position.x,
        y: monitor.position.y,
        width: monitor.size.width,
        height: monitor.size.height,
      },
      scale,
      opacityRef.current,
    );
    await saveGlanceLayout(s.gameId, layout);
  }, []);

  const scheduleSave = useCallback(() => {
    if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void persistLayout().catch((e) => console.error("glance layout save failed", e));
    }, SAVE_DEBOUNCE_MS);
  }, [persistLayout]);

  useEffect(() => {
    const win = getCurrentWindow();
    let unMoved: (() => void) | undefined;
    let unResized: (() => void) | undefined;
    void win.onMoved(() => scheduleSave()).then((u) => {
      unMoved = u;
    });
    void win.onResized(() => {
      if (urlRef.current) void placePage(ghostedRef.current);
      scheduleSave();
    }).then((u) => {
      unResized = u;
    });
    return () => {
      unMoved?.();
      unResized?.();
      if (saveTimerRef.current != null) window.clearTimeout(saveTimerRef.current);
    };
  }, [placePage, scheduleSave]);

  const close = useCallback(() => {
    void persistLayout()
      .catch(() => undefined)
      .finally(() => {
        void invoke("glance_popout_close").catch(() => undefined);
      });
  }, [persistLayout]);

  useEffect(() => {
    const unlisten = listen(GLANCE_ESCAPE_EVENT, () => {
      if (ghostedRef.current) return;
      close();
    });
    return () => void unlisten.then((u) => u());
  }, [close]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || ghostedRef.current) return;
      e.preventDefault();
      close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [close]);

  const setGhost = useCallback(
    async (on: boolean) => {
      const win = getCurrentWindow();
      setGhosted(on);
      ghostedRef.current = on;
      await invoke("glance_popout_set_ghosted", { ghosted: on }).catch(() => undefined);
      await win.setIgnoreCursorEvents(on).catch(console.error);
      // Layered alpha dims the native child page; CSS cannot.
      await invoke("glance_popout_set_opacity", {
        opacity: on ? opacityRef.current : 1,
      }).catch(console.error);
      if (urlRef.current) await placePage(on);
    },
    [placePage],
  );

  useEffect(() => {
    const unlisten = listen("glance-popout-unghost", () => {
      void setGhost(false);
    });
    return () => void unlisten.then((u) => u());
  }, [setGhost]);

  useEffect(() => {
    const unlisten = listenGameOverlayArrange((active) => {
      const decision = arrangeGhostDecision({
        arrangeActive: active,
        wasGhosted: active ? ghostedRef.current : arrangeGhostSnapshotRef.current,
      });
      if (active) {
        arrangeActiveRef.current = true;
        arrangeGhostSnapshotRef.current = ghostedRef.current;
        if (decision.leaveGhost) void setGhost(false);
        void getCurrentWindow().setAlwaysOnTop(true).catch(() => undefined);
        return;
      }
      arrangeActiveRef.current = false;
      void persistLayout()
        .catch(() => undefined)
        .finally(() => {
          if (decision.restoreGhost) void setGhost(true);
        });
    });
    return () => void unlisten.then((u) => u());
  }, [persistLayout, setGhost]);

  const stepOpacity = useCallback(async () => {
    const next = nextGlancePopoutOpacity(opacityRef.current);
    setOpacity(next);
    opacityRef.current = next;
    if (ghostedRef.current) {
      await invoke("glance_popout_set_opacity", { opacity: next }).catch(console.error);
    }
    scheduleSave();
  }, [scheduleSave]);

  const hasPage = session ? glancePopoutSessionHasPage(session) : false;
  const stripTitle = hasPage
    ? (session?.name ?? "Glance")
    : (session?.gameName ?? "Glance");
  const emptyBody =
    session && !hasPage
      ? `No pinned guide for ${session.gameName}. Pin one on the Guides tab in RuForge.`
      : null;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[color:var(--rf-surface-deep)] text-stone-100 select-none">
      <AppTooltipLayer />
      {!ghosted ? (
        <div
          className="relative z-20 flex h-7 shrink-0 items-center gap-1 bg-[color:var(--rf-surface-deep)] px-1.5"
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest("button")) return;
            void getCurrentWindow().startDragging();
          }}
        >
          <div className="min-w-0 flex-1 truncate px-1.5 text-[11px] font-semibold text-stone-300">
            {stripTitle}
          </div>
          {hasPage ? (
            <>
              <button
                type="button"
                data-tooltip="Ghost (click-through)"
                aria-label="Ghost"
                className={`${titlebarIconButtonClass} !h-7 !w-7`}
                onClick={() => void setGhost(true)}
              >
                <Ghost size={14} strokeWidth={2.25} />
              </button>
              <button
                type="button"
                data-tooltip={`Opacity ${Math.round(opacity * 100)}%`}
                aria-label="Step opacity"
                className={`${titlebarIconButtonClass} !h-7 !w-7`}
                onClick={() => void stepOpacity()}
              >
                <Circle size={14} strokeWidth={2.25} style={{ opacity }} />
              </button>
            </>
          ) : null}
          <button
            type="button"
            data-tooltip="Close"
            aria-label="Close"
            className={`${titlebarIconButtonClass} !h-7 !w-7`}
            onClick={close}
          >
            <X size={14} strokeWidth={2.25} />
          </button>
        </div>
      ) : null}

      {emptyBody ? (
        <div
          className="absolute inset-x-0 bottom-0 flex items-start px-4 py-3 text-[12px] leading-snug text-stone-400"
          style={{ top: GLANCE_POPOUT_STRIP_PX }}
        >
          {emptyBody}
        </div>
      ) : (
        <div
          className="absolute inset-x-0 bottom-0 bg-[color:var(--rf-surface-deep)]"
          style={{ top: ghosted ? 0 : GLANCE_POPOUT_STRIP_PX }}
          aria-hidden={!ready}
        />
      )}

      {!ghosted ? <WindowResizeEdges /> : null}
    </div>
  );
}
