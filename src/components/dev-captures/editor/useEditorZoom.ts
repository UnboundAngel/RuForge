import { useEffect, useRef, useState, type RefObject } from "react";
import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { useViewerZoom } from "../viewer/useViewerZoom";
import type { Rect, Size } from "../viewer/viewerLayout";

/** Canvases re-rasterize this long after the last zoom tick; CSS scale stands in until then. */
const SETTLE_MS = 150;
const STEP = 1.25;

type Live = { step(f: number): void; fit(): void; actual(): void; hold(): void };
let live: Live | null = null;

/** Keymap actions; they act on the mounted editor surface. */
export const editorZoom = {
  in: () => live?.step(STEP),
  out: () => live?.step(1 / STEP),
  fit: () => live?.fit(),
  actual: () => live?.actual(),
  /** Space down; its keyup is heard here, since the shell only routes keydown. */
  hold: () => live?.hold(),
};

/** The settled zoom for the zoom pill: percent of 1:1 physical px, and whether it sits at fit. */
export const useEditorZoomReadout = keepAcrossHmr(import.meta.hot, () => create(() => ({ percent: 100, fitted: true })));

/**
 * Editor zoom and pan on the viewer's zoom model: Ctrl+wheel about the cursor, zoom keys, Space-drag and middle-drag.
 * `fit` is where `region` sits at zoom 1, in box px. The transform is written per frame from a ref; `z` and `tick`
 * change only when a zoom or pan settles, so the canvases re-rasterize and the pipeline re-measures once.
 */
export function useEditorZoom(boxRef: RefObject<HTMLDivElement | null>, fit: Rect, region: Size, key: string) {
  const { layerRef, level, step, wheel, pan, reset, actualSize } = useViewerZoom(fit, region, key);
  const [view, setView] = useState({ key, z: 1, tick: 0 });
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let timer = 0;
    let space = false;
    let drag: { id: number; x: number; y: number } | null = null;
    const settle = (ms = SETTLE_MS) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setView((v) => ({ key: keyRef.current, z: level(), tick: v.tick + 1 })), ms);
    };
    const mark = () => {
      if (drag || space) box.dataset.pan = drag ? "grabbing" : "grab";
      else delete box.dataset.pan;
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      const r = box.getBoundingClientRect();
      wheel({ deltaY: e.deltaY, clientX: e.clientX - r.left, clientY: e.clientY - r.top });
      settle();
    };
    const down = (e: PointerEvent) => {
      if (drag || !(space || e.button === 1)) return;
      // Capture phase on the box, so the stage's tools never see a pan press.
      e.preventDefault();
      e.stopPropagation();
      box.setPointerCapture(e.pointerId);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      mark();
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== drag?.id) return;
      pan(e.clientX - drag.x, e.clientY - drag.y);
      drag.x = e.clientX;
      drag.y = e.clientY;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== drag?.id) return;
      drag = null;
      mark();
      settle(0);
    };
    const release = (e: Event) => {
      if (e instanceof KeyboardEvent && e.code !== "Space") return;
      space = false;
      mark();
    };
    const mine: Live = {
      step(f) {
        step(f);
        settle();
      },
      fit() {
        reset();
        settle(0);
      },
      actual() {
        actualSize();
        settle(0);
      },
      hold() {
        space = true;
        mark();
      },
    };
    live = mine;
    const boxListeners: [string, EventListener, AddEventListenerOptions?][] = [
      ["wheel", onWheel as EventListener, { passive: false }],
      ["pointerdown", down as EventListener, { capture: true }],
      ["pointermove", move as EventListener],
      ["pointerup", up as EventListener],
      ["pointercancel", up as EventListener],
    ];
    for (const [t, fn, o] of boxListeners) box.addEventListener(t, fn, o);
    window.addEventListener("keyup", release);
    window.addEventListener("blur", release);
    return () => {
      for (const [t, fn, o] of boxListeners) box.removeEventListener(t, fn, o);
      window.removeEventListener("keyup", release);
      window.removeEventListener("blur", release);
      window.clearTimeout(timer);
      if (live === mine) live = null;
    };
  }, [boxRef, level, step, wheel, pan, reset, actualSize]);

  const z = view.key === key ? view.z : 1;
  const percent = Math.round((z * fit.w * (window.devicePixelRatio || 1) * 100) / Math.max(1, region.w));
  useEffect(() => useEditorZoomReadout.setState({ percent, fitted: z <= 1 }), [percent, z]);

  return { stageRef: layerRef, z, tick: view.tick };
}
