import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { readDevCapturePng, writeDevCapturePng } from "../../lib/devCaptureIpc";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import {
  drawDevCaptureAnnotation,
  drawSelectionHandles,
  mapPointerToImage,
} from "./devCaptureAnnotateDraw";
import {
  applyDrag,
  cloneAnnotation,
  hitTestAnnotation,
  type AnnotationRef,
  type HitTarget,
} from "./devCaptureAnnotateHit";
import { measureTextLabel } from "./devCaptureTextBounds";
import { DevCaptureAnnotateHeader } from "./DevCaptureAnnotateHeader";
import { isSegmentTool, segmentBox } from "./devCaptureSegment";
import { useAutoClear } from "@/hooks/useAutoClear";
import { useMusicMenuEscape } from "../music/musicMenuDismiss";
import type {
  DevCaptureAnnotation,
  DevCaptureAnnotateTool,
  DevCaptureEntry,
  DevCaptureSegment,
} from "../../lib/devCapturesTypes";
import { emptyDevCaptureAnnotation } from "../../lib/devCapturesTypes";
import {
  motionDuration,
  overlayFadeTransition,
} from "../../lib/overlayMotion";

type DevCaptureAnnotateModalProps = {
  entry: DevCaptureEntry | null;
  onClose: () => void;
  onSaved: () => void;
};

export function DevCaptureAnnotateModal({
  entry,
  onClose,
  onSaved,
}: DevCaptureAnnotateModalProps) {
  const lastEntryRef = useRef<DevCaptureEntry | null>(entry);
  if (entry) lastEntryRef.current = entry;
  const reduceMotion = useReducedMotion();
  useMusicMenuEscape(entry != null, onClose);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const displayScaleRef = useRef(1);
  const textInputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{
    hit: HitTarget;
    originX: number;
    originY: number;
    snapshot: DevCaptureAnnotation;
  } | null>(null);

  const [tool, setTool] = useState<DevCaptureAnnotateTool>("line");
  const [annotation, setAnnotation] = useState<DevCaptureAnnotation>(emptyDevCaptureAnnotation);
  const [selection, setSelection] = useState<AnnotationRef | null>(null);
  const [segmentDraft, setSegmentDraft] = useState<DevCaptureSegment | null>(null);
  const [imageSize, setImageSize] = useState<{ w: number; h: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [copiedName, setCopiedName] = useState(false);
  const [textDraft, setTextDraft] = useState<{
    x: number;
    y: number;
    left: number;
    top: number;
    value: string;
  } | null>(null);

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    const canvasHost = canvasHostRef.current;
    const img = imageRef.current;
    if (!canvas || !viewport || !canvasHost || !img || !imageSize) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const vw = viewport.clientWidth;
    const vh = viewport.clientHeight;
    if (vw <= 0 || vh <= 0) return;

    const fitScale = Math.min(vw / imageSize.w, vh / imageSize.h);
    const drawW = imageSize.w * fitScale;
    const drawH = imageSize.h * fitScale;

    canvas.style.width = `${drawW}px`;
    canvas.style.height = `${drawH}px`;
    canvas.width = Math.round(drawW);
    canvas.height = Math.round(drawH);
    canvasHost.style.width = `${drawW}px`;
    canvasHost.style.height = `${drawH}px`;

    const displayScale = drawW / imageSize.w;
    displayScaleRef.current = displayScale;

    ctx.setTransform(displayScale, 0, 0, displayScale, 0, 0);
    ctx.clearRect(0, 0, imageSize.w, imageSize.h);
    ctx.drawImage(img, 0, 0, imageSize.w, imageSize.h);

    drawDevCaptureAnnotation(ctx, annotation, displayScale, {
      segment: segmentDraft,
      segmentTool: isSegmentTool(tool) ? tool : null,
    });
    drawSelectionHandles(ctx, annotation, selection, displayScale);
  }, [annotation, imageSize, segmentDraft, selection, tool]);

  const openName = entry?.name;

  useEffect(() => {
    const name = openName;
    if (!name) return;
    let cancelled = false;
    setAnnotation(emptyDevCaptureAnnotation());
    setSelection(null);
    setSegmentDraft(null);
    setTextDraft(null);
    setSaving(false);
    dragRef.current = null;
    void (async () => {
      try {
        const bytes = await readDevCapturePng(name);
        if (cancelled) return;
        const blob = new Blob([bytes], { type: "image/png" });
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        const img = new Image();
        img.onload = () => {
          if (cancelled) return;
          imageRef.current = img;
          setImageSize({ w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = () => {
          console.error("[dev-captures] blob image load failed");
        };
        img.src = url;
      } catch (e) {
        console.error("[dev-captures] read png failed", e);
      }
    })();
    return () => {
      cancelled = true;
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      imageRef.current = null;
      setImageSize(null);
    };
  }, [openName]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  useEffect(() => {
    const onResize = () => redraw();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [redraw]);

  useEffect(() => {
    if (!textDraft) return;
    requestAnimationFrame(() => textInputRef.current?.focus());
  }, [textDraft]);

  useAutoClear(copiedName, setCopiedName, false, 1500);

  const commitSegment = (seg: DevCaptureSegment) => {
    if (tool === "line") {
      setAnnotation((prev) => ({ ...prev, lines: [...prev.lines, seg] }));
    } else if (tool === "arrow") {
      setAnnotation((prev) => ({ ...prev, arrows: [...prev.arrows, seg] }));
    } else if (tool === "box") {
      const box = segmentBox(seg);
      if (box.w < 1 && box.h < 1) return;
      setAnnotation((prev) => ({ ...prev, boxes: [...prev.boxes, box] }));
    }
    setSegmentDraft(null);
  };

  const commitTextDraft = () => {
    if (!textDraft) return;
    const trimmed = textDraft.value.trim();
    if (trimmed) {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d") ?? undefined;
      const { w, h } = measureTextLabel(trimmed, displayScaleRef.current, ctx);
      setAnnotation((prev) => ({
        ...prev,
        texts: [
          ...prev.texts,
          { x: textDraft.x, y: textDraft.y, text: trimmed, w, h },
        ],
      }));
    }
    setTextDraft(null);
  };

  const copyFilename = async () => {
    const target = entry ?? lastEntryRef.current;
    if (!target) return;
    try {
      await writeText(target.name);
    } catch {
      await navigator.clipboard.writeText(target.name);
    }
    setCopiedName(true);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!imageSize || saving || textDraft) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { x, y } = mapPointerToImage(canvas, e.clientX, e.clientY, imageSize.w, imageSize.h);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    if (tool === "text") {
      const rect = canvas.getBoundingClientRect();
      setTextDraft({
        x,
        y,
        left: e.clientX - rect.left,
        top: e.clientY - rect.top,
        value: "",
      });
      return;
    }

    if (tool === "pin") {
      setAnnotation((prev) => ({
        ...prev,
        pins: [...prev.pins, { x, y, n: prev.pins.length + 1 }],
      }));
      return;
    }

    if (tool === "select") {
      const hit = hitTestAnnotation(annotation, x, y, displayScaleRef.current, ctx);
      if (hit) {
        setSelection({ kind: hit.kind, index: hit.index });
        dragRef.current = {
          hit,
          originX: x,
          originY: y,
          snapshot: cloneAnnotation(annotation),
        };
        canvas.setPointerCapture(e.pointerId);
      } else {
        setSelection(null);
      }
      return;
    }

    if (isSegmentTool(tool)) {
      canvas.setPointerCapture(e.pointerId);
      setSegmentDraft({ x1: x, y1: y, x2: x, y2: y });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !imageSize) return;
    const { x, y } = mapPointerToImage(canvas, e.clientX, e.clientY, imageSize.w, imageSize.h);

    if (dragRef.current) {
      const { hit, originX, originY, snapshot } = dragRef.current;
      setAnnotation(applyDrag(snapshot, hit, x, y, originX, originY));
      return;
    }

    if (!segmentDraft || !isSegmentTool(tool)) return;
    setSegmentDraft({ ...segmentDraft, x2: x, y2: y });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !imageSize) return;

    if (dragRef.current) {
      canvas.releasePointerCapture(e.pointerId);
      dragRef.current = null;
      return;
    }

    if (!segmentDraft || !isSegmentTool(tool)) return;
    canvas.releasePointerCapture(e.pointerId);
    const { x, y } = mapPointerToImage(canvas, e.clientX, e.clientY, imageSize.w, imageSize.h);
    commitSegment({ x1: segmentDraft.x1, y1: segmentDraft.y1, x2: x, y2: y });
  };

  const handleSave = async () => {
    const img = imageRef.current;
    const target = entry ?? lastEntryRef.current;
    if (!img || !imageSize || saving || !target) return;
    setSaving(true);
    try {
      const offscreen = document.createElement("canvas");
      offscreen.width = imageSize.w;
      offscreen.height = imageSize.h;
      const ctx = offscreen.getContext("2d");
      if (!ctx) throw new Error("canvas unsupported");
      ctx.drawImage(img, 0, 0, imageSize.w, imageSize.h);
      drawDevCaptureAnnotation(ctx, annotation, displayScaleRef.current);

      const bytes = await new Promise<Uint8Array>((resolve, reject) => {
        offscreen.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error("png encode failed"));
              return;
            }
            void blob.arrayBuffer().then((buf) => resolve(new Uint8Array(buf)));
          },
          "image/png",
        );
      });

      await writeDevCapturePng(target.name, bytes);
      onSaved();
    } catch (e) {
      console.error("[dev-captures] save failed", e);
      setSaving(false);
    }
  };

  return createPortal(
    <AnimatePresence>
      {entry ? (
    <motion.div
      key={entry.path}
      data-rf-capture-annotate
      className="fixed inset-0 z-[400] flex flex-col bg-[#110D0B] pt-[var(--rf-titlebar-h)]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={motionDuration(reduceMotion, overlayFadeTransition)}
    >
      <DevCaptureAnnotateHeader
        name={entry.name}
        copiedName={copiedName}
        onCopyName={() => void copyFilename()}
        tool={tool}
        onToolChange={(next) => {
          setTool(next);
          setSegmentDraft(null);
          setTextDraft(null);
          dragRef.current = null;
        }}
      />

      <div
        ref={viewportRef}
        className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden p-4"
      >
        <div ref={canvasHostRef} className="relative shrink-0">
          <canvas
            ref={canvasRef}
            className={`block touch-none ${
              tool === "select" ? "cursor-default" : "cursor-crosshair"
            }`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          />
          {textDraft ? (
            <input
              ref={textInputRef}
              type="text"
              value={textDraft.value}
              onChange={(e) => setTextDraft({ ...textDraft, value: e.target.value })}
              onBlur={() => commitTextDraft()}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") {
                  e.preventDefault();
                  commitTextDraft();
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setTextDraft(null);
                }
              }}
              onPointerDown={(e) => e.stopPropagation()}
              className="absolute z-20 min-w-[8rem] max-w-[min(24rem,50vw)] border border-[color:var(--accent)] bg-[#1D1613]/95 px-2 py-1 text-sm text-stone-100 outline-none"
              style={{
                left: textDraft.left,
                top: textDraft.top,
              }}
            />
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 justify-end gap-3 px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="px-5 py-2.5 text-[10px] font-black uppercase tracking-[0.2em] text-stone-500 hover:text-stone-200 disabled:opacity-40"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving || !imageSize}
          className="px-5 py-2.5 rounded-[12px] bg-[color:var(--accent)] text-[10px] font-black uppercase tracking-[0.2em] text-[#1D1613] disabled:opacity-40 active:scale-[0.98]"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  );
}
