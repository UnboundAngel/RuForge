import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { animate, motion, useReducedMotion } from "motion/react";
import { ArrowUpRight, Check, Link2, RotateCw, X } from "lucide-react";
import { closeFindBar, openFindBar, useFindBar } from "@/lib/findInPage";
import { guideHost } from "../lib/guides";
import { cn } from "@/lib/utils";
import { closeGlance, openInBrowser, useGlance, type GlanceTarget } from "./openResource";
import { useSiteColor, useSiteIcon } from "./siteLook";

const GLANCE_LOADED_EVENT = "glance-loaded";
const GLANCE_ESCAPE_EVENT = "glance-escape";
const GLANCE_FIND_EVENT = "glance-find";
/**
 * App overlays that can land over the page. The page is a native webview that paints above all
 * DOM, so each of these is cut out of it while visible. `data-glance-punch` opts anything else in.
 */
const PUNCH_SELECTOR =
  ".rf-music-tooltip, [data-music-menu-panel], [data-music-menu-flyout], .rf-toast, .rf-island-shell, [data-glance-punch]";
/** Page-sized surfaces sit in a bezel rim: the page is the well. */
const PANEL_RADIUS = 18;
const RIM = 7;
const RIM_RADIUS = 24;
const CARD_RADIUS = 18;
/** Room left of the rim for the button column. */
const RAIL = 52;
const OPEN_S = 0.5;
const CLOSE_S = 0.4;
const EASE_OUT = [0.16, 1, 0.3, 1] as const;
const EASE_IN_OUT = [0.4, 0, 0.2, 1] as const;
/** Slow sites still get shown once the morph is done; WebView2 paints them as they arrive. */
const LOAD_GRACE_MS = 2200;

type Rect = { left: number; top: number; width: number; height: number };

/** The content well's untransformed box, so measuring mid-shrink still gives the resting layout. */
function shellBox(): { box: Rect; scale: number } {
  const el = document.querySelector<HTMLElement>(".rf-main-content-shell");
  if (!el || !el.offsetWidth) {
    return { box: { left: 0, top: 40, width: window.innerWidth, height: window.innerHeight - 40 }, scale: 1 };
  }
  const r = el.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  return {
    box: { left: cx - el.offsetWidth / 2, top: cy - el.offsetHeight / 2, width: el.offsetWidth, height: el.offsetHeight },
    scale: r.width / el.offsetWidth,
  };
}

function rimRect(p: Rect): Rect {
  return { left: p.left - RIM, top: p.top - RIM, width: p.width + RIM * 2, height: p.height + RIM * 2 };
}

function panelRect(): Rect {
  const { box } = shellBox();
  const insetX = Math.max(RAIL + RIM + 16, Math.round(box.width * 0.08));
  const insetY = 14 + RIM;
  return {
    left: Math.round(box.left + insetX),
    top: Math.round(box.top + insetY),
    width: Math.round(box.width - insetX * 2),
    height: Math.round(box.height - insetY * 2),
  };
}

/** Where the card will sit once the well has grown back to full size. */
function restingRect(el: HTMLElement): Rect {
  const r = el.getBoundingClientRect();
  const { box, scale } = shellBox();
  if (scale === 1) return r;
  const cx = box.left + box.width / 2;
  const cy = box.top + box.height / 2;
  return {
    left: cx + (r.left - cx) / scale,
    top: cy + (r.top - cy) / scale,
    width: r.width / scale,
    height: r.height / scale,
  };
}

function clip(r: Rect, radius: number): string {
  const right = window.innerWidth - (r.left + r.width);
  const bottom = window.innerHeight - (r.top + r.height);
  return `inset(${r.top}px ${right}px ${bottom}px ${r.left}px round ${radius}px)`;
}

const sleep = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));

type Hole = { x: number; y: number; width: number; height: number; radius: number };

function overlayHoles(p: Rect): Hole[] {
  const holes: Hole[] = [];
  for (const el of document.querySelectorAll<HTMLElement>(PUNCH_SELECTOR)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    if (r.right <= p.left || r.left >= p.left + p.width || r.bottom <= p.top || r.top >= p.top + p.height) continue;
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || Number(style.opacity) < 0.05) continue;
    holes.push({
      x: Math.floor(r.left),
      y: Math.floor(r.top),
      width: Math.ceil(r.width),
      height: Math.ceil(r.height),
      radius: Math.min(parseFloat(style.borderTopLeftRadius) || 0, r.width / 2, r.height / 2),
    });
  }
  return holes;
}

/** Bumped per mount; a late cleanup from an older glance (StrictMode remounts too) must not close a newer one. */
let session = 0;

/** Zen-style glance: the page grows out of the card it came from and shrinks back into it. */
export function GlanceHost() {
  const target = useGlance((s) => s.target);
  if (!target) return null;
  return createPortal(<Glance key={`${target.resource.url}|${target.from.x}|${target.from.y}`} target={target} />, document.body);
}

type Phase = "opening" | "loading" | "open" | "closing";

function Glance({ target }: { target: GlanceTarget }) {
  const { url, name } = target.resource;
  const reduce = useReducedMotion() ?? false;
  const layerRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<Rect>(panelRect);
  const panelRef = useRef(panel);
  panelRef.current = panel;
  const [phase, setPhase] = useState<Phase>("opening");
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const placing = useRef<Promise<unknown>>(Promise.resolve());
  const icon = useSiteIcon(url);
  const color = useSiteColor(url);

  const place = useCallback((p: Rect): Promise<boolean> => {
    const placed = invoke("glance_place", { x: p.left, y: p.top, width: p.width, height: p.height, radius: PANEL_RADIUS }).then(
      () => true,
      (e) => {
        console.error("glance place failed", e);
        return false;
      },
    );
    placing.current = placed;
    return placed;
  }, []);

  const requestClose = useCallback(async () => {
    if (phaseRef.current === "closing") return;
    phaseRef.current = "closing";
    setPhase("closing");
    delete document.documentElement.dataset.glance;
    await placing.current;
    await invoke("glance_close").catch(() => {});
    const el = layerRef.current;
    if (el) {
      const to = target.source?.isConnected ? restingRect(target.source) : target.from;
      const duration = reduce ? 0 : CLOSE_S;
      await Promise.all([
        animate(el, { clipPath: clip(to, CARD_RADIUS) }, { duration, ease: EASE_IN_OUT }),
        animate(el, { opacity: [1, 1, 0] }, { duration, times: [0, 0.25, 1], ease: "easeOut" }),
      ]);
    }
    closeGlance();
  }, [target, reduce]);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.glance = "open";
    const mine = ++session;
    let alive = true;
    let markLoaded = () => {};
    const loaded = new Promise<void>((r) => (markLoaded = r));
    const unlisten = listen(GLANCE_LOADED_EVENT, () => markLoaded());
    const p = panelRef.current;
    const giveUp = () => {
      if (!alive || mine !== session) return;
      openInBrowser(url);
      void requestClose();
    };
    const accent = getComputedStyle(target.source ?? document.documentElement).getPropertyValue("--accent").trim();
    const opened = invoke("glance_open", { url, width: p.width, height: p.height, accent }).then(
      () => true,
      (e) => {
        console.error("glance open failed", e);
        giveUp();
        return false;
      },
    );

    const el = layerRef.current;
    const duration = reduce ? 0 : OPEN_S;
    const grow = el
      ? Promise.all([
          animate(el, { clipPath: [clip(target.from, CARD_RADIUS), clip(rimRect(p), RIM_RADIUS)] }, { duration, ease: EASE_OUT }),
          animate(el, { opacity: [0, 1] }, { duration: reduce ? 0 : 0.14, ease: "easeOut" }),
        ])
      : Promise.resolve();

    const live = () => alive && phaseRef.current !== "closing";
    void (async () => {
      await grow;
      if (!live()) return;
      setPhase("loading");
      if (!(await opened) || !live()) return;
      await Promise.race([loaded, sleep(LOAD_GRACE_MS)]);
      if (!live()) return;
      if (!(await place(panelRef.current))) return giveUp();
      if (live()) setPhase("open");
    })();

    return () => {
      alive = false;
      void unlisten.then((u) => u());
      void placing.current.then(() => {
        if (mine !== session) return;
        delete root.dataset.glance;
        void invoke("glance_close").catch(() => {});
      });
    };
    // Runs once per glance; the key on <Glance> remounts it for a new one.
  }, []);

  const openFind = useCallback(() => {
    if (phaseRef.current !== "open") return;
    const p = panelRef.current;
    openFindBar("glance", { top: p.top + 10, right: window.innerWidth - (p.left + p.width) + 10 });
  }, []);
  const escape = useCallback(() => {
    const find = useFindBar.getState();
    if (find.open && find.target === "glance") closeFindBar();
    else void requestClose();
  }, [requestClose]);

  useEffect(
    () => () => {
      if (useFindBar.getState().target === "glance") closeFindBar();
    },
    [],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = (e.ctrlKey || e.metaKey) && !e.altKey;
      const key = e.key.toLowerCase();
      if (e.key === "Escape") escape();
      else if (mod && key === "f") openFind();
      else if ((mod && key === "r") || e.key === "F5") void invoke("glance_reload").catch(() => {});
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    const onResize = () => {
      if (phaseRef.current === "closing") return;
      const p = panelRect();
      setPanel(p);
      if (layerRef.current && phaseRef.current !== "opening") layerRef.current.style.clipPath = clip(rimRect(p), RIM_RADIUS);
      if (phaseRef.current === "open") void place(p);
      const find = useFindBar.getState();
      if (find.open && find.target === "glance") {
        useFindBar.setState({ anchor: { top: p.top + 10, right: window.innerWidth - (p.left + p.width) + 10 } });
      }
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onResize);
    };
  }, [escape, openFind, place]);

  useEffect(() => {
    const unlistens = [listen(GLANCE_ESCAPE_EVENT, escape), listen(GLANCE_FIND_EVENT, openFind)];
    return () => unlistens.forEach((u) => void u.then((f) => f()));
  }, [escape, openFind]);

  useEffect(() => {
    if (phase !== "open") return;
    let frame = 0;
    let last = "[]";
    const tick = () => {
      const holes = overlayHoles(panelRef.current);
      const key = JSON.stringify(holes);
      if (key !== last) {
        last = key;
        void invoke("glance_holes", { holes }).catch(() => {});
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  const settled = phase === "loading" || phase === "open";

  return (
    <>
      <motion.div
        aria-hidden
        initial={{ opacity: 0 }}
        animate={{ opacity: phase === "closing" ? 0 : 1 }}
        transition={{ duration: reduce ? 0 : phase === "closing" ? CLOSE_S : OPEN_S * 0.6, ease: "easeOut" }}
        onPointerDown={() => void requestClose()}
        className="fixed inset-x-0 bottom-0 top-[var(--rf-titlebar-h)] z-[85] bg-black/45"
      />
      <div
        ref={layerRef}
        role="dialog"
        aria-label={`${name} in glance`}
        style={
          {
            "--site": color ?? undefined,
            clipPath: clip(target.from, CARD_RADIUS),
            opacity: 0,
          } as CSSProperties
        }
        className="pointer-events-none fixed inset-0 z-[86] bg-[color:var(--rf-surface)]"
      >
        <div
          className="pointer-events-auto absolute flex flex-col items-center justify-center rounded-[18px] bg-[color:color-mix(in_srgb,var(--site,var(--rf-field))_16%,var(--rf-well-raised))]"
          style={{ left: panel.left, top: panel.top, width: panel.width, height: panel.height }}
        >
          <div
            className={cn(
              "flex flex-col items-center transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]",
              settled ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0",
            )}
          >
            <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-[18px] bg-[color:var(--rf-field)]">
              {icon ? <img src={icon} alt="" draggable={false} className="h-9 w-9 object-contain" /> : null}
            </span>
            <p className="mt-4 text-[15px] font-bold text-stone-100">{name}</p>
            <p className="mt-0.5 text-[12px] font-semibold text-stone-500">{guideHost(url)}</p>
            <span className="relative mt-5 block h-1 w-28 overflow-hidden rounded-full bg-[color:var(--rf-field)]">
              <span className="rf-download-progress-indeterminate absolute inset-y-0 left-0 rounded-full bg-[color:color-mix(in_srgb,var(--site,var(--accent))_70%,white)]" />
            </span>
          </div>
        </div>
      </div>
      <GlanceRail panel={panel} visible={settled} url={url} onClose={() => void requestClose()} />
    </>
  );
}

function GlanceRail({
  panel,
  visible,
  url,
  onClose,
}: {
  panel: Rect;
  visible: boolean;
  url: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1400);
    return () => window.clearTimeout(t);
  }, [copied]);

  const buttons: { key: string; Icon: typeof X; tip: string; keys?: string; onClick: () => void }[] = [
    { key: "close", Icon: X, tip: "Close", keys: "Esc", onClick: onClose },
    {
      key: "reload",
      Icon: RotateCw,
      tip: "Reload",
      keys: "Ctrl+R",
      onClick: () => void invoke("glance_reload").catch(() => {}),
    },
    {
      key: "browser",
      Icon: ArrowUpRight,
      tip: "Open in browser",
      onClick: () => {
        openInBrowser(url);
        onClose();
      },
    },
    {
      key: "copy",
      Icon: copied ? Check : Link2,
      tip: copied ? "Copied" : "Copy link",
      onClick: () => {
        void navigator.clipboard
          .writeText(url)
          .then(() => setCopied(true))
          .catch(() => {});
      },
    },
  ];

  return (
    <div
      className="fixed z-[87] flex flex-col gap-2"
      style={{ left: panel.left - RIM - 8 - 36, top: panel.top - RIM }}
    >
      {buttons.map(({ key, Icon, tip, keys, onClick }, i) => (
        <button
          key={key}
          type="button"
          onClick={onClick}
          data-tooltip={tip}
          data-tooltip-shortcut={keys}
          aria-label={tip}
          tabIndex={visible ? 0 : -1}
          style={{ transitionDelay: visible ? `${i * 45}ms` : "0ms" }}
          className={cn(
            "flex h-9 w-9 items-center justify-center rounded-full bg-[color:var(--rf-well-raised)] text-stone-300 transition-[opacity,transform,background-color,color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[color:var(--rf-field-hover)] hover:text-stone-50 active:scale-[0.92]",
            visible ? "translate-x-0 opacity-100" : "pointer-events-none -translate-x-1.5 opacity-0",
            key === "copy" && Icon === Check && "text-[color:var(--accent)]",
          )}
        >
          <Icon size={16} strokeWidth={2.25} />
        </button>
      ))}
    </div>
  );
}
