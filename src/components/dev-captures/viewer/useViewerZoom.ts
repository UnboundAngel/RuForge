import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { actualZoom, clampPan, NO_ZOOM, zoomAt, type Rect, type Size, type Zoom } from "./viewerLayout";

const MAX_PHYSICAL = 4;

/**
 * Zoom and pan of the current slide. The transform lives in a ref and is written once per frame;
 * React only hears when the slide crosses between fit and zoomed (zones and cursor change then).
 */
export function useViewerZoom(fit: Rect, nat: Size | null, resetKey: string | null) {
  const layerRef = useRef<HTMLDivElement | null>(null);
  const zoomRef = useRef<Zoom>(NO_ZOOM);
  const liveRef = useRef({ fit, nat });
  liveRef.current = { fit, nat };
  const frameRef = useRef(0);
  const [zoomed, setZoomed] = useState(false);

  const write = useCallback((next: Zoom) => {
    zoomRef.current = next;
    setZoomed(next.z > 1);
    // Fit clears now, not next frame: a reset before navigation must reach the slide that is leaving.
    if (next.z === 1 && layerRef.current) layerRef.current.style.transform = "";
    if (frameRef.current) return;
    frameRef.current = requestAnimationFrame(() => {
      frameRef.current = 0;
      const v = zoomRef.current;
      const el = layerRef.current;
      if (el) el.style.transform = v.z === 1 ? "" : `translate3d(${v.x}px, ${v.y}px, 0) scale(${v.z})`;
    });
  }, []);

  const api = useMemo(() => {
    const actual = () => actualZoom(liveRef.current.nat, liveRef.current.fit, window.devicePixelRatio || 1);
    // An upscaled shot (actual < 1) still zooms 4x past fit.
    const maxZ = () => Math.max(1, actual()) * MAX_PHYSICAL;
    const at = (clientX: number, clientY: number) => {
      const f = liveRef.current.fit;
      return { x: clientX - (f.x + f.w / 2), y: clientY - (f.y + f.h / 2) };
    };
    return {
      isZoomed: () => zoomRef.current.z > 1,
      reset: () => write(NO_ZOOM),
      level: () => zoomRef.current.z,
      /** Multiplies the zoom about the center, for zoom keys. */
      step: (f: number) => write(zoomAt(zoomRef.current, zoomRef.current.z * f, { x: 0, y: 0 }, liveRef.current.fit, maxZ())),
      wheel: (e: Pick<WheelEvent, "deltaY" | "clientX" | "clientY">) => {
        const z = zoomRef.current.z * 2 ** (-e.deltaY / 200);
        write(zoomAt(zoomRef.current, z, at(e.clientX, e.clientY), liveRef.current.fit, maxZ()));
      },
      pan: (dx: number, dy: number) => {
        const v = zoomRef.current;
        write(clampPan({ z: v.z, x: v.x + dx, y: v.y + dy }, liveRef.current.fit));
      },
      /** Double-click: fit when zoomed, else actual size (2x for shots shown at or past 1:1) about the point. */
      toggleAt: (clientX: number, clientY: number) => {
        if (zoomRef.current.z > 1) return write(NO_ZOOM);
        const target = actual() > 1.01 ? actual() : 2;
        write(zoomAt(NO_ZOOM, target, at(clientX, clientY), liveRef.current.fit, maxZ()));
      },
      actualSize: () => write(zoomAt(NO_ZOOM, actual(), { x: 0, y: 0 }, liveRef.current.fit, maxZ())),
    };
  }, [write]);

  // Layout phase, so a caller measuring the layer in its own layout effect never sees the old zoom.
  useLayoutEffect(() => {
    zoomRef.current = NO_ZOOM;
    setZoomed(false);
    if (layerRef.current) layerRef.current.style.transform = "";
  }, [resetKey]);

  useEffect(() => () => cancelAnimationFrame(frameRef.current), []);

  return { layerRef, zoomed, ...api };
}
