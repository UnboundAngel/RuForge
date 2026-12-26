import { useEffect, useMemo, useRef, type HTMLAttributes, type PointerEvent, type RefObject } from "react";
import { startDevCaptureFileDrag } from "@/lib/devCaptureIpc";
import {
  closeDevCaptureViewer,
  guardDevCaptureEdit,
  leaveDevCaptureEditor,
  useDevCaptureViewer,
} from "@/lib/devCaptureViewerStore";
import { isDevCaptureClip } from "@/lib/devCapturesTypes";
import { isLinuxPlatform } from "@/platformPaths";
import { wheelStep } from "./viewerLayout";
import type { useViewerZoom } from "./useViewerZoom";

const DRAG_SLOP_PX = 6;
const WHEEL_LOCK_MS = 280;

type Zoom = ReturnType<typeof useViewerZoom>;

const currentName = () => {
  const s = useDevCaptureViewer.getState();
  return s.list[s.index]?.name ?? null;
};

/**
 * Wheel, drag and backdrop clicks. Everything reads live values from refs or the store, so the
 * handlers never re-subscribe per frame.
 */
export function useViewerInput(
  active: boolean,
  rootRef: RefObject<HTMLElement | null>,
  stageRef: RefObject<HTMLElement | null>,
  zoom: Zoom,
  nav: (delta: -1 | 1) => void,
) {
  const live = useRef({ active, zoom, nav });
  live.current = { active, zoom, nav };

  useEffect(() => {
    const root = rootRef.current;
    if (!active || !root) return;
    let acc = 0;
    let lockedUntil = 0;
    // Non-passive and always preventDefault on Ctrl+wheel, or WebView2 zooms the whole page.
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const { zoom: z, nav: go } = live.current;
      const name = currentName();
      if (e.ctrlKey) {
        if (name && !isDevCaptureClip(name)) z.wheel(e);
        return;
      }
      if (z.isZoomed()) return z.pan(-e.deltaX, -e.deltaY);
      if (!e.shiftKey && Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
      if (performance.now() < lockedUntil) return;
      const sideways = e.shiftKey ? e.deltaX || e.deltaY : e.deltaX;
      const r = wheelStep(acc, sideways);
      acc = r.acc;
      if (!r.step) return;
      lockedUntil = performance.now() + WHEEL_LOCK_MS;
      go(r.step);
    };
    root.addEventListener("wheel", onWheel, { passive: false });
    return () => root.removeEventListener("wheel", onWheel);
  }, [active, rootRef]);

  const drag = useRef<{ x: number; y: number; id: number; pan: boolean; done: boolean } | null>(null);
  const pointer = useMemo<HTMLAttributes<HTMLDivElement>>(
    () => ({
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => {
        // In edit mode a drag here would start a native file drag-out instead of a mark.
        if (e.button !== 0 || !live.current.active) return;
        const pan = live.current.zoom.isZoomed();
        drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, pan, done: false };
        if (pan) e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => {
        const d = drag.current;
        if (!d || d.done || d.id !== e.pointerId) return;
        if (d.pan) {
          live.current.zoom.pan(e.clientX - d.x, e.clientY - d.y);
          d.x = e.clientX;
          d.y = e.clientY;
          return;
        }
        if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < DRAG_SLOP_PX) return;
        d.done = true;
        const name = currentName();
        // Linux has no native file drag out of the webview (drag.rs stub).
        if (!name || isLinuxPlatform()) return;
        void startDevCaptureFileDrag([name]).catch((err) => console.error("[dev-captures] drag failed", err));
      },
      onPointerUp: () => {
        drag.current = null;
      },
      onPointerCancel: () => {
        drag.current = null;
      },
      onDoubleClick: (e) => {
        if (!live.current.active) return;
        const name = currentName();
        if (name && !isDevCaptureClip(name)) live.current.zoom.toggleAt(e.clientX, e.clientY);
      },
    }),
    [],
  );

  // A drag that starts on the image and ends on the backdrop must not close, so both ends count.
  const downOnStage = useRef(false);
  const backdrop = useMemo<HTMLAttributes<HTMLDivElement>>(
    () => ({
      onPointerDown: (e) => {
        downOnStage.current = e.button === 0 && e.target === stageRef.current;
      },
      onPointerUp: (e) => {
        const hit = downOnStage.current && e.target === stageRef.current;
        downOnStage.current = false;
        const s = useDevCaptureViewer.getState();
        if (!hit || s.phase !== "open") return;
        if (s.mode === "edit") guardDevCaptureEdit(leaveDevCaptureEditor);
        else closeDevCaptureViewer();
      },
    }),
    [stageRef],
  );

  return { pointer, backdrop };
}
