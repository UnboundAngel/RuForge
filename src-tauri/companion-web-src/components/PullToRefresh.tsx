import { useEffect, useRef, useState, type RefObject } from "react";

const TRIGGER_PX = 64;
const HOLD_PX = 52;
const MAX_PULL_PX = 120;
const MIN_BUSY_MS = 700;
const SETTLE_MS = 420;
const RUBBER = 0.5;
const RING_LEN = 88;
const EASE = "cubic-bezier(0.32, 0.72, 0, 1)";

export type PullPhase = "idle" | "busy" | "done";

type Options = {
  enabled: boolean;
  onRefresh: () => Promise<void>;
};

/** `transition` is the CSS timing to settle with, or "" while the finger drives it. */
type PullWatcher = { scroller: HTMLElement; fn: (dist: number, transition: string) => void };
const watchers = new Set<PullWatcher>();

/** Lets a page stretch its own art with the pull instead of only sliding down with it. */
export function watchPull(scroller: HTMLElement, fn: PullWatcher["fn"]): () => void {
  const w = { scroller, fn };
  watchers.add(w);
  return () => {
    watchers.delete(w);
  };
}

/** Moves every direct child, since a pushed page's first child is only its sticky bar. */
function paintBody(scroller: HTMLElement, dist: number, animate: boolean) {
  for (const child of Array.from(scroller.children) as HTMLElement[]) {
    child.style.transition = animate ? `transform ${SETTLE_MS}ms ${EASE}` : "none";
    child.style.transform = dist > 0 ? `translate3d(0, ${dist}px, 0)` : "";
  }
  for (const w of watchers) if (w.scroller === scroller) w.fn(dist, animate ? `${SETTLE_MS}ms ${EASE}` : "");
}

function paintRing(ring: HTMLDivElement | null, dist: number, animate: boolean) {
  if (!ring) return;
  const p = Math.min(1, dist / TRIGGER_PX);
  ring.style.transition = animate ? `opacity ${SETTLE_MS}ms ${EASE}, transform ${SETTLE_MS}ms ${EASE}` : "none";
  ring.style.opacity = String(Math.min(1, p * 1.6));
  ring.style.setProperty("--pull", String(p));
}

function pullableScroller(e: TouchEvent): HTMLElement | null {
  if (e.touches.length !== 1) return null;
  const el = (e.target as Element).closest<HTMLElement>(".ph-scroll");
  if (!el || el.hidden || el.scrollTop > 0) return null;
  return el;
}

/**
 * Pull past the top of any page: the page follows the finger and a ring fills. On release
 * the page eases to a resting gap where the ring spins while the PC is re-checked, then
 * eases back, so the content never jumps or blanks.
 */
export function usePullToRefresh({ enabled, onRefresh }: Options) {
  const ringRef = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<PullPhase>("idle");
  const refreshRef = useRef(onRefresh);
  refreshRef.current = onRefresh;
  const busyRef = useRef(false);

  useEffect(() => {
    if (!enabled) return;
    let scroller: HTMLElement | null = null;
    let startX = 0;
    let startY = 0;
    let pull = 0;
    let pulling = false;

    const paint = (el: HTMLElement, dist: number, animate: boolean) => {
      paintBody(el, dist, animate);
      paintRing(ringRef.current, dist, animate);
    };

    const settle = (el: HTMLElement) => {
      setPhase("done");
      paint(el, 0, true);
      window.setTimeout(() => {
        busyRef.current = false;
        setPhase("idle");
      }, SETTLE_MS);
    };

    const refresh = (el: HTMLElement) => {
      busyRef.current = true;
      setPhase("busy");
      paint(el, HOLD_PX, true);
      const started = performance.now();
      void refreshRef.current().finally(() => {
        window.setTimeout(() => settle(el), Math.max(0, MIN_BUSY_MS - (performance.now() - started)));
      });
    };

    const onStart = (e: TouchEvent) => {
      pulling = false;
      scroller = busyRef.current ? null : pullableScroller(e);
      if (!scroller) return;
      startX = e.touches[0]!.clientX;
      startY = e.touches[0]!.clientY;
    };
    const onMove = (e: TouchEvent) => {
      if (!scroller) return;
      const dx = e.touches[0]!.clientX - startX;
      const dy = e.touches[0]!.clientY - startY;
      // A sideways start belongs to the page's swipe-back.
      if (!pulling && Math.abs(dx) > Math.abs(dy)) {
        scroller = null;
        return;
      }
      if (dy <= 0 || scroller.scrollTop > 0) {
        if (pulling) paint(scroller, 0, false);
        pulling = false;
        return;
      }
      pulling = true;
      pull = Math.min(MAX_PULL_PX, dy * RUBBER);
      if (e.cancelable) e.preventDefault();
      paint(scroller, pull, false);
    };
    const onEnd = () => {
      const el = scroller;
      scroller = null;
      if (!pulling || !el) return;
      pulling = false;
      if (pull >= TRIGGER_PX) refresh(el);
      else paint(el, 0, true);
    };

    const root = document.querySelector(".ph-main") ?? document;
    root.addEventListener("touchstart", onStart as EventListener, { passive: true });
    root.addEventListener("touchmove", onMove as EventListener, { passive: false });
    root.addEventListener("touchend", onEnd);
    root.addEventListener("touchcancel", onEnd);
    return () => {
      root.removeEventListener("touchstart", onStart as EventListener);
      root.removeEventListener("touchmove", onMove as EventListener);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", onEnd);
    };
  }, [enabled]);

  return { ringRef, phase };
}

export function PullRing({ ringRef, phase }: { ringRef: RefObject<HTMLDivElement | null>; phase: PullPhase }) {
  return (
    <>
      <div ref={ringRef as RefObject<HTMLDivElement>} className={`ph-pull ph-pull--${phase}`} aria-hidden>
        <svg viewBox="0 0 32 32" width="32" height="32">
          <circle className="ph-pull-track" cx="16" cy="16" r="14" />
          <circle className="ph-pull-fill" cx="16" cy="16" r="14" strokeDasharray={RING_LEN} />
        </svg>
      </div>
      {phase === "busy" ? <span className="ph-sr" role="status">Checking your PC</span> : null}
    </>
  );
}
