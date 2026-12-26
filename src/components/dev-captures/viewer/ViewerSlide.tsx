import { useEffect, useRef, useState, type HTMLAttributes, type RefObject } from "react";
import { motion, useReducedMotion } from "motion/react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import { mediaSrc } from "@/lib/mediaSrc";
import { exitTransition, motionDuration, OVERLAY_EASE, overlayFadeTransition, overlayPanelTransition, pageSlideTransition } from "@/lib/overlayMotion";
import { useDevCaptureThumbSrc } from "../useDevCaptureThumbSrc";
import { ViewerClipControls } from "./ViewerClipControls";
import type { Rect, Size, Slot } from "./viewerLayout";

export type SlideRefs = {
  layer: RefObject<HTMLDivElement | null>;
  outer: RefObject<HTMLDivElement | null>;
  inner: RefObject<HTMLDivElement | null>;
};

type Props = {
  entry: DevCaptureEntry;
  fit: Rect;
  slot: Slot;
  /** Offset from the current slide; 0 is current. */
  d: number;
  /** Mount the full image or clip (the decode window); otherwise the cached thumb only. */
  full: boolean;
  /** The shot the viewer opened on: it starts visible so the morph owns its entrance. */
  openedOn: boolean;
  closing: boolean;
  thumbSrc: string | null;
  refs: SlideRefs | null;
  onDims: (name: string, size: Size) => void;
  onNav: (() => void) | null;
  pointer: HTMLAttributes<HTMLDivElement> | null;
};

function FullMedia({ entry, current, onDims }: { entry: DevCaptureEntry; current: boolean; onDims: Props["onDims"] }) {
  const clip = isDevCaptureClip(entry.name);
  const [ready, setReady] = useState(false);
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const reduce = useReducedMotion();

  // Decode off the main thread before it shows, so the first paint of a 4K shot is not a long task.
  useEffect(() => {
    const img = imgRef.current;
    if (!img) return;
    let live = true;
    img.decode().then(
      () => live && setReady(true),
      () => {},
    );
    return () => {
      live = false;
    };
  }, [entry.path, entry.modifiedMs]);

  useEffect(() => {
    if (!video) return;
    if (current) void video.play().catch(() => {});
    else video.pause();
  }, [video, current]);

  const fade = motionDuration(reduce, overlayFadeTransition).duration;
  const style = { opacity: ready ? 1 : 0, transition: `opacity ${fade}s cubic-bezier(${OVERLAY_EASE.join(",")})` };
  return (
    <>
      {clip ? (
        <video
          ref={setVideo}
          src={`${mediaSrc(entry.path)}#t=0.1`}
          muted
          loop
          playsInline
          preload="metadata"
          className="absolute inset-0 h-full w-full object-cover"
          style={style}
          onLoadedMetadata={(e) => onDims(entry.name, { w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })}
          onLoadedData={() => setReady(true)}
        />
      ) : (
        <img
          ref={imgRef}
          src={`${convertFileSrc(entry.path)}?v=${entry.modifiedMs}`}
          alt={entry.name}
          draggable={false}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          style={style}
          onLoad={(e) => onDims(entry.name, { w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
        />
      )}
      {clip && current ? <ViewerClipControls video={video} /> : null}
    </>
  );
}

export function ViewerSlide({ entry, fit, slot, d, full, openedOn, closing, thumbSrc, refs, onDims, onNav, pointer }: Props) {
  const reduce = useReducedMotion();
  const cached = useDevCaptureThumbSrc(entry, !thumbSrc).src;
  const thumb = thumbSrc ?? cached;
  const fadeOut = closing && d !== 0;
  // Reduced motion: slides jump to their slots and only cross-fade.
  const settle = reduce ? { duration: 0, opacity: overlayFadeTransition } : pageSlideTransition;
  const exit = reduce
    ? { opacity: 0, transition: exitTransition(null, overlayFadeTransition) }
    : { opacity: 0, scale: 0.96, transition: exitTransition(reduce, overlayPanelTransition) };

  return (
    <motion.div
      className="rf-capture-viewer-slide absolute"
      data-rf-viewer-slide={d}
      style={{ left: fit.x, top: fit.y, width: fit.w, height: fit.h, zIndex: d === 0 ? 2 : 1, pointerEvents: d === 0 || onNav ? "auto" : "none" }}
      initial={{ x: slot.x, scale: slot.scale, opacity: openedOn ? 1 : 0 }}
      animate={{ x: slot.x, scale: slot.scale, opacity: fadeOut ? 0 : slot.opacity }}
      exit={exit}
      transition={fadeOut ? exitTransition(null, overlayFadeTransition) : settle}
      onClick={onNav ?? undefined}
    >
      <div ref={refs?.layer} className="h-full w-full" {...pointer}>
        <div ref={refs?.outer} className="relative h-full w-full overflow-hidden rounded-[12px] bg-stone-900">
          <div ref={refs?.inner} className="absolute inset-0">
            {thumb ? <img src={thumb} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : null}
            {full ? <FullMedia entry={entry} current={d === 0} onDims={onDims} /> : null}
          </div>
        </div>
      </div>
    </motion.div>
  );
}
