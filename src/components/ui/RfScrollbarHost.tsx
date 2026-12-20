import { useEffect } from "react";
import { clamp } from "@/lib/clamp";
import { glideIntoRange } from "./scrollShrinkGlide";

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

const THUMB_CLASS = "rf-scrollbar-thumb";
const MIN_THUMB = 32;
/** Subpixel / layout noise — not a real scroll need. */
const MIN_OVERFLOW = 2;
/** Near-full thumb = tiny overflow reading as a stuck accent line. */
const MAX_THUMB_RATIO = 0.96;
/** Thumb sits 3px from the edge and is 5px wide; the rest is a gap before content. */
const LANE_PX = 12;

type Bind = {
  thumb: HTMLElement;
  layout: () => void;
  stop: () => void;
};

const bound = new WeakMap<HTMLElement, Bind>();
const boundEls = new Set<HTMLElement>();


/**
 * The thumb's box counts as the scroller's scrollable overflow, translated or not. Left at the
 * bottom, or taller than a scroller that just shrank, it keeps the old scroll height alive: the
 * content stays scrolled into empty space after it shrinks (a section collapsing, rows marked read).
 */
function parkThumb(thumb: HTMLElement) {
  if (thumb.style.transform !== "none") thumb.style.transform = "none";
  if (thumb.style.height !== "0px") thumb.style.height = "0px";
}

function hideThumb(thumb: HTMLElement) {
  parkThumb(thumb);
  thumb.style.opacity = "0";
  thumb.style.visibility = "hidden";
  thumb.style.pointerEvents = "none";
}

function showThumb(thumb: HTMLElement) {
  thumb.style.opacity = "1";
  // "visible" would override a hidden ancestor, so a kept-mounted hidden tab painted its thumb
  // over the active tab's.
  thumb.style.visibility = "inherit";
  thumb.style.pointerEvents = "auto";
}

function bindRfScrollbar(el: HTMLElement) {
  if (bound.has(el)) return;
  if (el.classList.contains("scrollbar-none")) return;

  const thumb = document.createElement("div");
  thumb.className = THUMB_CLASS;
  thumb.setAttribute("aria-hidden", "true");
  hideThumb(thumb);

  const style = getComputedStyle(el);
  if (style.position === "static") el.style.position = "relative";
  el.appendChild(thumb);

  let thumbH = MIN_THUMB;
  let thumbTop = 0;
  let dragging = false;
  let dragStartY = 0;
  let dragStartTop = 0;

  // A sticky header inside the scroller sets this so the track starts below it.
  const insetTop = () => {
    const n = Number(el.dataset.rfScrollbarInsetTop);
    return Number.isFinite(n) && n > 0 ? n : 0;
  };
  const trackHeight = () => Math.max(0, el.clientHeight - insetTop());

  const paint = () => {
    thumb.style.height = `${thumbH}px`;
    thumb.style.transform = `translateY(${el.scrollTop + insetTop() + thumbTop}px)`;
  };

  // Keeps row/card hover fills out from under the thumb: top the right padding up to the lane
  // while the scroller overflows. Content only widens when it comes off, so it cannot re-trigger overflow.
  let laneOn = false;
  let prevInlinePad = "";
  const setLane = (on: boolean) => {
    if (on === laneOn) return;
    laneOn = on;
    if (on) {
      prevInlinePad = el.style.paddingRight;
      const base = parseFloat(getComputedStyle(el).paddingRight) || 0;
      if (base < LANE_PX) el.style.paddingRight = `${LANE_PX}px`;
    } else {
      el.style.paddingRight = prevInlinePad;
    }
  };

  let cancelGlide: (() => void) | null = null;
  const layout = () => {
    if (cancelGlide) return;
    parkThumb(thumb);
    // WebKit keeps a stale scrollTop after the content shrinks until the next user scroll, and the
    // thumb painted back at that offset keeps the range alive. Chromium clamps on its own.
    const limit = Math.max(0, el.scrollHeight - el.clientHeight);
    if (el.scrollTop > limit + MIN_OVERFLOW && !prefersReducedMotion()) {
      hideThumb(thumb);
      cancelGlide = glideIntoRange(el, limit, () => {
        cancelGlide = null;
        if (bound.has(el)) layout();
      });
      return;
    }
    if (el.scrollTop > limit) el.scrollTop = limit;
    const { scrollTop, scrollHeight, clientHeight } = el;
    if (clientHeight <= 0) {
      hideThumb(thumb);
      return;
    }
    const maxScroll = scrollHeight - clientHeight;
    if (maxScroll <= MIN_OVERFLOW) {
      hideThumb(thumb);
      setLane(false);
      return;
    }
    setLane(true);
    const track = trackHeight();
    thumbH = Math.max(MIN_THUMB, (clientHeight / scrollHeight) * track);
    if (track <= 0 || thumbH / track >= MAX_THUMB_RATIO) {
      hideThumb(thumb);
      return;
    }
    showThumb(thumb);
    const maxThumb = Math.max(0, track - thumbH);
    thumbTop = maxThumb <= 0 ? 0 : (scrollTop / maxScroll) * maxThumb;
    paint();
  };

  const onScroll = () => {
    if (!dragging) layout();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (!dragging) return;
    const maxScroll = el.scrollHeight - el.clientHeight;
    const maxThumb = Math.max(0, trackHeight() - thumbH);
    const nextTop = clamp(dragStartTop + (e.clientY - dragStartY), 0, maxThumb);
    el.scrollTop = maxThumb <= 0 ? 0 : (nextTop / maxThumb) * maxScroll;
    thumbTop = nextTop;
    paint();
  };

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    thumb.dataset.dragging = "false";
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
  };

  const onPointerUp = (e: PointerEvent) => {
    try {
      thumb.releasePointerCapture(e.pointerId);
    } catch {
      /* already released */
    }
    endDrag();
    layout();
  };

  const onPointerDown = (e: PointerEvent) => {
    e.preventDefault();
    e.stopPropagation();
    dragging = true;
    thumb.dataset.dragging = "true";
    dragStartY = e.clientY;
    dragStartTop = thumbTop;
    thumb.setPointerCapture(e.pointerId);
    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);
  };

  thumb.addEventListener("pointerdown", onPointerDown);
  el.addEventListener("scroll", onScroll, { passive: true });

  const ro = new ResizeObserver(() => layout());
  ro.observe(el);
  // Content size changes often do not resize the scroller box itself, and children mounted
  // after bind (a list replacing a spinner) must be watched too or animated growth goes unseen.
  const observeChildren = () => {
    for (const child of el.children) {
      if (child !== thumb) ro.observe(child);
    }
  };
  observeChildren();
  const childMo = new MutationObserver(() => {
    observeChildren();
    layout();
  });
  childMo.observe(el, { childList: true });

  layout();
  requestAnimationFrame(layout);

  bound.set(el, {
    thumb,
    layout,
    stop: () => {
      bound.delete(el);
      cancelGlide?.();
      endDrag();
      thumb.removeEventListener("pointerdown", onPointerDown);
      el.removeEventListener("scroll", onScroll);
      ro.disconnect();
      childMo.disconnect();
      thumb.remove();
      setLane(false);
      bound.delete(el);
      boundEls.delete(el);
    },
  });
  boundEls.add(el);
}

function unbindRfScrollbar(el: HTMLElement) {
  bound.get(el)?.stop();
}

function startRfScrollbars(root: ParentNode = document.body): () => void {
  const dirty = new Set<Node>();

  const scan = (all: boolean) => {
    for (const el of [...boundEls]) {
      if (!el.isConnected || !el.classList.contains("rf-scrollbar")) unbindRfScrollbar(el);
    }
    // Kids may have grown after bind, so remeasure overflow, but only in scrollers that hold a
    // mutation: every layout() forces a reflow, and box resizes are already caught by the ResizeObserver.
    const touched = new Set<HTMLElement>();
    if (!all) {
      for (const node of dirty) {
        for (let n: Node | null = node; n; n = n.parentNode) {
          if (boundEls.has(n as HTMLElement)) touched.add(n as HTMLElement);
        }
      }
    }
    dirty.clear();
    root.querySelectorAll<HTMLElement>(".rf-scrollbar").forEach((el) => {
      if (!el.isConnected) return;
      const existing = bound.get(el);
      if (existing) {
        if (all || touched.has(el)) existing.layout();
        return;
      }
      bindRfScrollbar(el);
    });
  };

  // Mutations arrive in bursts, so coalesce to one scan per frame.
  let scanFrame = 0;
  const scheduleScan = (records: MutationRecord[]) => {
    for (const r of records) dirty.add(r.target);
    if (scanFrame) return;
    scanFrame = requestAnimationFrame(() => {
      scanFrame = 0;
      scan(false);
    });
  };

  const mo = new MutationObserver(scheduleScan);
  mo.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["class"],
  });
  scan(true);

  return () => {
    mo.disconnect();
    if (scanFrame) cancelAnimationFrame(scanFrame);
    for (const el of [...boundEls]) unbindRfScrollbar(el);
  };
}

export function RfScrollbarHost() {
  useEffect(() => startRfScrollbars(), []);
  return null;
}
