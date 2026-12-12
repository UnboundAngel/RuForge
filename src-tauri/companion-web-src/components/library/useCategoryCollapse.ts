import { useEffect, useRef } from "react";

// Each row collapses over this much scroll, starting once it reaches the bar's bottom edge.
const SPAN = 72;
const LEAD = 8;
// The big title is gone under the bar between these scroll offsets.
const TITLE_FROM = 12;
const TITLE_SPAN = 32;
// Row glyphs are 28px, the bar's are 24px.
const GLYPH_END = 24 / 28;
// The last stretch of each flight crossfades the row glyph into the bar's own button.
const HANDOFF = 0.8;

type Point = { x: number; y: number };

type Parts = {
  rows: HTMLElement[];
  glyphs: HTMLElement[];
  rests: HTMLElement[];
  slots: HTMLElement[];
  dock: HTMLElement;
  title: HTMLElement;
  fill: HTMLElement;
};

type Geo = Parts & { from: Point[]; to: Point[]; start: number[] };

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const all = (root: HTMLElement, sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));

function query(root: HTMLElement): Parts | null {
  const dock = root.querySelector<HTMLElement>("[data-dock]");
  const title = root.querySelector<HTMLElement>("[data-dock-title]");
  const fill = root.querySelector<HTMLElement>("[data-dock-fill]");
  if (!dock || !title || !fill) return null;
  const parts = { rows: all(root, "[data-cat-row]"), glyphs: all(root, "[data-cat-glyph]"), rests: all(root, "[data-cat-rest]"), slots: all(root, "[data-dock-slot]") };
  return parts.rows.length === parts.slots.length ? { ...parts, dock, title, fill } : null;
}

function centerOf(el: Element, left: number, top: number): Point {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2 - left, y: r.top + r.height / 2 - top };
}

/**
 * Glyph centers in the root's own coordinates, slot centers in the dock's, which is pinned to
 * the scroller's top. Both are scroll-independent, so this runs on resize only, never per frame.
 */
function measure(root: HTMLElement, parts: Parts): Geo {
  for (const g of parts.glyphs) g.style.transform = "";
  const base = root.getBoundingClientRect();
  const dockTop = parts.dock.getBoundingClientRect().top;
  const barBottom = parts.fill.offsetHeight;
  return {
    ...parts,
    from: parts.glyphs.map((g) => centerOf(g, base.left, base.top)),
    to: parts.slots.map((s) => centerOf(s, base.left, dockTop)),
    start: parts.rows.map((r) => Math.max(0, r.getBoundingClientRect().top - base.top - barBottom + LEAD)),
  };
}

function paintRow(geo: Geo, i: number, y: number, ease: (v: number) => number) {
  const u = ease(clamp01((y - geo.start[i]!) / SPAN));
  const from = geo.from[i]!;
  const to = geo.to[i]!;
  const hand = clamp01((u - HANDOFF) / (1 - HANDOFF));
  const glyph = geo.glyphs[i]!;
  const slot = geo.slots[i]!;
  glyph.style.transform = u > 0 ? `translate3d(${(to.x - from.x) * u}px, ${(to.y - (from.y - y)) * u}px, 0) scale(${1 - (1 - GLYPH_END) * u})` : "";
  glyph.style.opacity = String(1 - hand);
  slot.style.opacity = String(hand);
  slot.style.pointerEvents = hand > 0.5 ? "auto" : "none";
  geo.rests[i]!.style.opacity = String(1 - clamp01(u * 2.2));
  geo.rows[i]!.style.pointerEvents = u > 0.4 ? "none" : "";
}

function paint(geo: Geo, y: number, reduce: boolean) {
  const ease = reduce ? (v: number) => (v >= 0.5 ? 1 : 0) : (v: number) => v;
  const t = ease(clamp01((y - TITLE_FROM) / TITLE_SPAN));
  geo.fill.style.opacity = String(t);
  geo.title.style.opacity = String(t);
  geo.title.style.transform = `translate3d(0, ${(1 - t) * 6}px, 0)`;
  for (let i = 0; i < geo.rows.length; i++) paintRow(geo, i, y, ease);
}

/**
 * Library root: as the page scrolls, each category row hands its glyph up into the compact bar
 * and fades its label, so the five rows end as one row of icons under a centered title.
 * Scroll-linked through one rAF per frame; writes transform and opacity only.
 */
export function useCategoryCollapse<T extends HTMLElement>() {
  const ref = useRef<T>(null);

  useEffect(() => {
    const root = ref.current;
    const scroller = root?.closest<HTMLElement>(".ph-scroll");
    const parts = root ? query(root) : null;
    if (!root || !scroller || !parts) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let geo: Geo | null = null;
    let frame = 0;
    const draw = () => {
      frame = 0;
      if (geo) paint(geo, Math.max(0, scroller.scrollTop), reduce.matches);
    };
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    const remeasure = () => {
      if (root.offsetWidth === 0) return;
      geo = measure(root, parts);
      draw();
    };
    const ro = new ResizeObserver(remeasure);
    ro.observe(root);
    scroller.addEventListener("scroll", queue, { passive: true });
    void document.fonts.ready.then(remeasure);
    return () => {
      ro.disconnect();
      scroller.removeEventListener("scroll", queue);
      cancelAnimationFrame(frame);
    };
  }, []);

  return ref;
}
