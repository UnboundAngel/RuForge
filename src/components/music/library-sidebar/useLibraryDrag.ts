import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { animate, useMotionValue } from "framer-motion";
import { overlayPanelTransition } from "@/lib/overlayMotion";
import { placeId } from "../musicLibrarySidebar";

/** Rows carry this attribute on their direct wrapper inside the scrolling list. */
export const LIBRARY_DRAG_ATTR = "data-lib-id";

const START_PX = 5;
/** A row's middle band merges; the outer bands move the gap there. */
const MERGE_FROM = 0.28;
const MERGE_TO = 0.72;
const EDGE_PX = 44;
const MAX_SCROLL_PX = 14;

export type LibraryDragState = {
  id: string;
  mergeId: string | null;
  width: number;
  height: number;
  /** "merging": dropped on a row, waiting for the confirm; the chip is gone. */
  phase: "dragging" | "landing" | "merging";
};

type Session = {
  id: string;
  pointerId: number;
  startX: number;
  startY: number;
  offX: number;
  offY: number;
  clientX: number;
  clientY: number;
  /** The pointer moved since the last frame's hit test. */
  moved: boolean;
  w: number;
  h: number;
  started: boolean;
  startOrder: string[];
};

/** The row or tile under the point; past either end of the list, the first or last one. */
function rowAt(rows: HTMLElement[], cx: number, cy: number): HTMLElement | undefined {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return undefined;
  if (cy < first.offsetTop) return first;
  if (cy >= last.offsetTop + last.offsetHeight) return last;
  // Nearest along the line the pointer is on: a list has one row per line, the wall several tiles.
  let best: HTMLElement | undefined;
  let bestDx = Infinity;
  for (const r of rows) {
    if (cy < r.offsetTop || cy >= r.offsetTop + r.offsetHeight) continue;
    const dx = Math.abs(cx - (r.offsetLeft + r.offsetWidth / 2));
    if (dx < bestDx) {
      best = r;
      bestDx = dx;
    }
  }
  return best;
}

type Options = {
  ids: string[];
  onReorder: (order: string[], id: string) => void;
  /** Resolves once the merge is done or declined. */
  onMerge: (id: string, targetId: string) => Promise<void>;
};

/**
 * Pointer-driven reorder and merge for Your Library. Rows reflow live around a gap while the
 * dragged row rides under the pointer as a chip; React only re-renders when the gap or the
 * merge target changes, the chip itself moves through motion values.
 */
export function useLibraryDrag({ ids, onReorder, onMerge }: Options) {
  const listRef = useRef<HTMLDivElement>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [drag, setDrag] = useState<LibraryDragState | null>(null);
  const [order, setOrder] = useState<string[] | null>(null);
  const session = useRef<Session | null>(null);
  const orderRef = useRef<string[]>(ids);
  const mergeRef = useRef<string | null>(null);
  const frame = useRef(0);
  const latest = useRef({ ids, onReorder, onMerge });
  latest.current = { ids, onReorder, onMerge };

  const setLiveOrder = (next: string[]) => {
    orderRef.current = next;
    setOrder(next);
  };
  const setMerge = (next: string | null) => {
    if (mergeRef.current === next) return;
    mergeRef.current = next;
    setDrag((d) => (d ? { ...d, mergeId: next } : d));
  };

  const hitTest = useCallback((clientX: number, clientY: number) => {
    const s = session.current;
    const list = listRef.current;
    if (!s || !list) return;
    // offsetTop ignores the transforms of rows still sliding, so the test never chases an animation.
    const rect = list.getBoundingClientRect();
    const cx = clientX - rect.left;
    const cy = clientY - rect.top + list.scrollTop;
    const rows = Array.from(list.querySelectorAll<HTMLElement>(`:scope > [${LIBRARY_DRAG_ATTR}]`));
    const row = rowAt(rows, cx, cy);
    if (!row) return;
    const targetId = row.getAttribute(LIBRARY_DRAG_ATTR)!;
    if (targetId === s.id) {
      setMerge(null);
      return;
    }
    // Grid tiles (the cover wall) sit side by side, so before and after run left to right.
    const t =
      row.offsetWidth < list.clientWidth * 0.75
        ? (cx - row.offsetLeft) / Math.max(1, row.offsetWidth)
        : (cy - row.offsetTop) / Math.max(1, row.offsetHeight);
    if (t >= MERGE_FROM && t <= MERGE_TO) {
      setMerge(targetId);
      return;
    }
    setMerge(null);
    const next = placeId(orderRef.current, s.id, targetId, t < MERGE_FROM ? "before" : "after");
    if (next.join("\n") !== orderRef.current.join("\n")) setLiveOrder(next);
  }, []);

  const autoScroll = useCallback(() => {
    const s = session.current;
    const list = listRef.current;
    if (!s?.started || !list) return;
    const rect = list.getBoundingClientRect();
    const up = rect.top + EDGE_PX - s.clientY;
    const down = s.clientY - (rect.bottom - EDGE_PX);
    const step = up > 0 ? -up : down > 0 ? down : 0;
    if (step !== 0) list.scrollTop += Math.max(-MAX_SCROLL_PX, Math.min(MAX_SCROLL_PX, step / 3));
    // Once per frame at most: a fast mouse sends several moves a frame, each a layout read.
    if (step !== 0 || s.moved) {
      s.moved = false;
      hitTest(s.clientX, s.clientY);
    }
    frame.current = requestAnimationFrame(autoScroll);
  }, [hitTest]);

  const slotRect = (id: string) => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`:scope > [${LIBRARY_DRAG_ATTR}="${CSS.escape(id)}"]`);
    if (!list || !row) return null;
    const rect = list.getBoundingClientRect();
    return { left: rect.left + row.offsetLeft, top: rect.top + row.offsetTop - list.scrollTop, row };
  };

  const finish = useCallback(() => {
    setDrag(null);
    setOrder(null);
    mergeRef.current = null;
  }, []);

  const flyHome = useCallback(
    (id: string, then?: () => void) => {
      const slot = slotRect(id);
      setDrag((d) => (d ? { ...d, phase: "landing", mergeId: null } : d));
      if (!slot) {
        then?.();
        finish();
        return;
      }
      void Promise.all([
        animate(x, slot.left, overlayPanelTransition),
        animate(y, slot.top, overlayPanelTransition),
      ]).then(() => {
        then?.();
        finish();
      });
    },
    [finish, x, y],
  );

  const end = useCallback(
    (cancelled: boolean) => {
      const s = session.current;
      session.current = null;
      cancelAnimationFrame(frame.current);
      delete document.documentElement.dataset.rfDragging;
      if (!s?.started) return;
      // The pointerup that ends a drag would also click the row under it.
      const swallow = (e: Event) => {
        e.stopPropagation();
        e.preventDefault();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);

      const targetId = mergeRef.current;
      if (cancelled) {
        setLiveOrder(s.startOrder);
        requestAnimationFrame(() => flyHome(s.id));
        return;
      }
      if (targetId) {
        const slot = slotRect(targetId);
        setDrag((d) => (d ? { ...d, phase: "merging" } : d));
        if (slot) {
          void animate(x, slot.left + (slot.row.offsetWidth - s.w) / 2, overlayPanelTransition);
          void animate(y, slot.top + (slot.row.offsetHeight - s.h) / 2, overlayPanelTransition);
        }
        void latest.current.onMerge(s.id, targetId).finally(finish);
        return;
      }
      const moved = orderRef.current.join("\n") !== s.startOrder.join("\n");
      flyHome(s.id, moved ? () => latest.current.onReorder(orderRef.current, s.id) : undefined);
    },
    [finish, flyHome, x, y],
  );

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const s = session.current;
      if (!s || e.pointerId !== s.pointerId) return;
      s.clientX = e.clientX;
      s.clientY = e.clientY;
      if (!s.started) {
        if (Math.hypot(e.clientX - s.startX, e.clientY - s.startY) < START_PX) return;
        const slot = slotRect(s.id);
        if (!slot) return;
        s.started = true;
        s.offX = s.startX - slot.left;
        s.offY = s.startY - slot.top;
        s.w = slot.row.offsetWidth;
        s.h = slot.row.offsetHeight;
        s.startOrder = latest.current.ids;
        orderRef.current = s.startOrder;
        mergeRef.current = null;
        document.documentElement.dataset.rfDragging = "";
        setOrder(s.startOrder);
        setDrag({ id: s.id, mergeId: null, width: s.w, height: s.h, phase: "dragging" });
        frame.current = requestAnimationFrame(autoScroll);
      }
      x.set(e.clientX - s.offX);
      y.set(e.clientY - s.offY);
      s.moved = true;
    };
    const onUp = (e: PointerEvent) => {
      const s = session.current;
      if (!s || e.pointerId !== s.pointerId) return;
      // A move from this frame may not be hit-tested yet; the drop goes where the pointer is.
      if (s.started && s.moved && e.type === "pointerup") hitTest(s.clientX, s.clientY);
      end(e.type === "pointercancel");
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && session.current?.started) {
        e.stopPropagation();
        end(true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey, true);
      cancelAnimationFrame(frame.current);
    };
  }, [autoScroll, end, hitTest, x, y]);

  const dragRef = useRef(drag);
  dragRef.current = drag;
  // Stable, so rows holding it never re-render because a drag started or ended.
  const onPointerDown = useCallback(
    (e: ReactPointerEvent, id: string) => {
      if (e.button !== 0 || dragRef.current) return;
      session.current = {
        id,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        offX: 0,
        offY: 0,
        clientX: e.clientX,
        clientY: e.clientY,
        moved: false,
        w: 0,
        h: 0,
        started: false,
        startOrder: [],
      };
    },
    [],
  );

  return { listRef, x, y, drag, order: order ?? ids, onPointerDown };
}
