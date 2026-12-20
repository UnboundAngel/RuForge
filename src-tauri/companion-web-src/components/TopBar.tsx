import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, m } from "motion/react";
import { useEdgeFade } from "../motion/edgeFade";
import { useReduced } from "../motion";
import { INSTANT } from "../motion/reduced";
import "./topbar.css";

type TopSub<S extends string> = { id: S; label: string };
export type TopTab<T extends string, S extends string = string> = { id: T; label: string; subs?: TopSub<S>[] };

type Tabs<T extends string, S extends string> = {
  value: T;
  sub: S | null;
  options: TopTab<T, S>[];
  onChange: (v: T) => void;
  onSub: (s: S | null) => void;
};

type Props<T extends string, S extends string> = {
  trailing?: ReactNode;
  /** The logo opens the side menu, as Spotify's profile picture does. */
  onAvatar: () => void;
  tabs?: Tabs<T, S>;
};

const PILL_SPRING = { type: "spring", bounce: 0.12, visualDuration: 0.24 } as const;
const FILL_OVERLAP = 8;
const GROW = { type: "spring", bounce: 0, visualDuration: 0.26 } as const;

/** Each label's width: a segment's label keeps its full width while the segment itself is still growing. */
function useLabelWidths(labels: string) {
  const els = useRef<(HTMLSpanElement | null)[]>([]);
  const [widths, setWidths] = useState<number[]>([]);
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      if (!live) return;
      const next = els.current.slice(0, labels.split("\n").length).map((el) => el?.offsetWidth ?? 0);
      setWidths((cur) => (next.length === cur.length && next.every((w, i) => w === cur[i]) ? cur : next));
    };
    measure();
    // Labels settle after mount (sub-filters growing in, a web font landing), so follow their real size.
    const ro = new ResizeObserver(measure);
    for (const el of els.current) if (el) ro.observe(el);
    return () => {
      live = false;
      ro.disconnect();
    };
  }, [labels]);
  const bind = (i: number) => (el: HTMLSpanElement | null) => {
    els.current[i] = el;
  };
  return { widths, bind };
}

/** One top filter; while picked, its sub-filters grow out of it inside the same capsule, as Spotify's Music grows Following. */
function PillGroup<T extends string, S extends string>({ tab, tabs, reduce }: { tab: TopTab<T, S>; tabs: Tabs<T, S>; reduce: boolean }) {
  const on = tab.id === tabs.value;
  const subs = on ? (tab.subs ?? []) : [];
  const sub = on ? tabs.sub : null;
  const target = subs.findIndex((s) => s.id === sub) + 1;
  const { widths, bind } = useLabelWidths([tab.label, ...subs.map((s) => s.label)].join("\n"));
  // Targets come from the labels' full widths, so fill and tint head for where the segment ends up, not where it is mid-growth.
  const left = widths.slice(0, target).reduce((a, b) => a + b, 0);
  const width = widths[target] ?? widths[0] ?? 0;
  // A picked sub-filter is its own full pill laid over the parent's edge, so it never reads as a wipe clipped at the boundary.
  const lap = target > 0 ? FILL_OVERLAP : 0;
  const fillX = left - lap;
  const fillW = width + lap;
  const spring = reduce ? INSTANT : PILL_SPRING;
  return (
    <div className="ph-tb-group" data-sub={sub ? "" : undefined}>
      {/* Spotify tints the capsule from the parent up to the picked sub; it grows with the fill instead of painting ahead of it. */}
      <m.span
        className="ph-tb-tint"
        initial={false}
        animate={{ width: left + width, opacity: sub ? 1 : 0 }}
        transition={spring}
      />
      <AnimatePresence initial={false}>
        {on ? (
          <m.span
            key="fill"
            className="ph-tb-pill-fill"
            initial={{ opacity: 0, x: fillX, width: fillW }}
            animate={{ opacity: 1, x: fillX, width: fillW }}
            exit={{ opacity: 0 }}
            transition={spring}
          />
        ) : null}
      </AnimatePresence>
      <button
        type="button"
        role="tab"
        aria-selected={on && !sub}
        className="ph-tb-pill"
        onClick={() => (on ? tabs.onSub(null) : tabs.onChange(tab.id))}
      >
        <span ref={bind(0)} className="ph-tb-pill-label">{tab.label}</span>
      </button>
      <AnimatePresence initial={false}>
        {subs.map((s, i) => (
          <m.button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={sub === s.id}
            className="ph-tb-pill ph-tb-seg"
            initial={{ width: 0 }}
            animate={{ width: "auto" }}
            exit={{ width: 0 }}
            transition={reduce ? INSTANT : GROW}
            onClick={() => tabs.onSub(s.id)}
          >
            <span ref={bind(i + 1)} className="ph-tb-pill-label">{s.label}</span>
          </m.button>
        ))}
      </AnimatePresence>
    </div>
  );
}

/** Spotify Home's single pinned row: logo, filter pills that scroll sideways when they run out of room, then the trailing buttons. */
export function TopBar<T extends string, S extends string = string>({ trailing, onAvatar, tabs }: Props<T, S>) {
  const reduce = useReduced();
  const pillsRef = useRef<HTMLDivElement>(null);
  useEdgeFade(pillsRef);
  return (
    <header className="ph-tb">
      <button type="button" className="ph-tb-avatar-btn" aria-label="Open menu" onClick={onAvatar}>
        <img className="ph-tb-avatar" src="/apple-touch-icon.png" alt="" draggable={false} />
      </button>
      <div ref={pillsRef} className="ph-tb-pills ph-edge-fade" role="tablist">
        {tabs?.options.map((t) => <PillGroup key={t.id} tab={t} tabs={tabs} reduce={reduce} />)}
      </div>
      {trailing}
    </header>
  );
}

/** One round dark button. */
export function TopBarButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="ph-tb-btn" aria-label={label} onClick={onClick}>
      {children}
    </button>
  );
}
