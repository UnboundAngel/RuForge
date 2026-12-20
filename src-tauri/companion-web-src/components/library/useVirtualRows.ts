import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { defaultRangeExtractor, useVirtualizer, type Range } from "@tanstack/react-virtual";

// A song row is 80px plus the list's 4px gap; both are read off a real row once in case the CSS moves.
const STRIDE_GUESS = 84;
const GAP_GUESS = 4;
// About a screen either side, so a fast fling on iOS lands on rows that are already built.
const OVERSCAN = 8;

export type RowSlot = { kind: "row"; index: number } | { kind: "gap"; key: string; height: number };

/** Where `el` sits in the scroller's content. offsetTop ignores transforms, so the page's entry slide can't skew it. */
function contentTop(el: HTMLElement, scroller: HTMLElement): number {
  let y = 0;
  for (let n: HTMLElement | null = el; n && n !== scroller; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

type Metrics = { margin: number; stride: number; gap: number };

function readMetrics(list: HTMLElement, scroller: HTMLElement, rowSelector: string, prev: Metrics): Metrics {
  const row = list.querySelector<HTMLElement>(rowSelector);
  const gap = parseFloat(getComputedStyle(list).rowGap) || 0;
  const stride = row && row.offsetHeight > 0 ? row.offsetHeight + gap : prev.stride;
  return { margin: contentTop(list, scroller), stride, gap: row ? gap : prev.gap };
}

const sameMetrics = (a: Metrics, b: Metrics) => a.margin === b.margin && a.stride === b.stride && a.gap === b.gap;

/** Spacers stand in for runs of rows that are not built; each eats one flex gap of its own. */
function toSlots(indexes: number[], count: number, m: Metrics): RowSlot[] {
  const slots: RowSlot[] = [];
  const spacer = (from: number, to: number, key: string) => {
    if (to > from) slots.push({ kind: "gap", key, height: (to - from) * m.stride - m.gap });
  };
  let next = 0;
  for (const index of indexes) {
    spacer(next, index, next === 0 ? "top" : `gap-${next}`);
    slots.push({ kind: "row", index });
    next = index + 1;
  }
  spacer(next, count, "end");
  return slots;
}

/**
 * Builds only the fixed-height rows near the viewport of the `.ph-scroll` the list lives in;
 * spacers keep the full height so the scroll position and the large title never move.
 * `pinned` stays built wherever it is, so a row is never torn down under a finger mid-swipe.
 */
export function useVirtualRows(count: number, pinned: number | null, rowSelector: string) {
  const listRef = useRef<HTMLDivElement>(null);
  const [metrics, setMetrics] = useState<Metrics>({ margin: 0, stride: STRIDE_GUESS, gap: GAP_GUESS });

  const extract = useCallback(
    (range: Range) => {
      const out = defaultRangeExtractor(range);
      return pinned === null || out.includes(pinned) ? out : [...out, pinned].sort((a, b) => a - b);
    },
    [pinned],
  );

  const virtualizer = useVirtualizer({
    count,
    getScrollElement: () => listRef.current?.closest<HTMLElement>(".ph-scroll") ?? null,
    estimateSize: () => metrics.stride,
    overscan: OVERSCAN,
    scrollMargin: metrics.margin,
    rangeExtractor: extract,
    initialRect: { width: 0, height: window.innerHeight },
  });

  // The header above the list grows and shrinks (count, sort line), which moves where the rows start.
  useLayoutEffect(() => {
    const list = listRef.current;
    const scroller = list?.closest<HTMLElement>(".ph-scroll");
    if (!list || !scroller) return;
    const read = () => setMetrics((prev) => {
      const next = readMetrics(list, scroller, rowSelector, prev);
      return sameMetrics(prev, next) ? prev : next;
    });
    read();
    const ro = new ResizeObserver(read);
    ro.observe(scroller.firstElementChild ?? list);
    return () => ro.disconnect();
  }, [rowSelector]);

  // Sizes are cached per row inside the virtualizer; a measured stride has to replace the guess.
  useLayoutEffect(() => {
    virtualizer.measure();
  }, [virtualizer, metrics.stride]);

  const indexes = virtualizer.getVirtualItems().map((v) => v.index);
  return { listRef, slots: toSlots(indexes, count, metrics) };
}
