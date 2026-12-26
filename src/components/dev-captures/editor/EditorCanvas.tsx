import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { currentDoc, useEditorDoc } from "./doc/editorDocStore";
import { canvasFill, sizeUnit, type Box } from "./doc/markTypes";
import type { TextMark } from "./render/textLayout";
import { SelectionOverlay } from "./SelectionOverlay";
import { TextMarkEditor } from "./TextMarkEditor";
import { MAX_UPSCALE } from "../viewer/viewerLayout";
import { bindCropLeave, canvasArea, cropOrFull } from "./tools/crop";
import { commitText } from "./tools/text";
import { useEditorZoom } from "./useEditorZoom";
import { usePointerPipeline } from "./usePointerPipeline";

const MAX_CANVAS_PX = 8192;
/** Room around the canvas in the crop tool, so edge handles are never cut off and an edge has room to grow outward. */
const CROP_PAD_PX = 32;

type Size = { w: number; h: number };
type TextEdit = { mark: TextMark; isNew: boolean };

/**
 * The drawing surface: image, committed marks, live ink and the overlay, contain-fit in its box and at zoom 1 never past
 * the viewer's upscale cap. Outside the crop tool only the crop shows; the crop tool shows the whole image around it.
 * The ink canvases cover the image plus any canvas the crop grew, so marks out there draw and hit like any other.
 * Reads tool and style from the doc store and writes marks back to it. `nat` is the decoded original's size.
 */
export function EditorCanvas({ src, nat }: { src: string; nat: Size }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const committedRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<SVGSVGElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const textRef = useRef<TextEdit | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [text, setText] = useState<TextEdit | null>(null);
  const cropping = useEditorDoc((s) => s.tool === "crop");
  const crop = useEditorDoc((s) => s.history.present.crop);
  const fill = useEditorDoc((s) => canvasFill(s.history.present));
  const clear = useEditorDoc((s) => s.history.present.bg === "clear");
  // The crop under a press: refitting to a crop that grows mid-drag would move the stage under the pointer.
  const [held, setHeld] = useState<{ crop: Box | null } | null>(null);

  useLayoutEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    const down = () => {
      if (useEditorDoc.getState().tool === "crop") setHeld({ crop: currentDoc().crop });
    };
    const up = () => setHeld(null);
    el.addEventListener("pointerdown", down, true);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    return () => {
      ro.disconnect();
      el.removeEventListener("pointerdown", down, true);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
  }, []);
  useEffect(bindCropLeave, []);

  const dpr = window.devicePixelRatio || 1;
  const shown = held ? held.crop : crop;
  const area = canvasArea(shown, nat);
  // The crop tool shows the whole image plus any canvas the crop grew; elsewhere only the crop shows.
  const r = cropping ? area : cropOrFull(shown, nat);
  const clip = cropping ? null : crop;
  const pad = cropping ? CROP_PAD_PX : 0;
  const k = Math.max(0, Math.min((box.w - 2 * pad) / r.w, (box.h - 2 * pad) / r.h, MAX_UPSCALE / dpr));
  const fit = { w: r.w * k, h: r.h * k, x: (box.w - r.w * k) / 2, y: (box.h - r.h * k) / 2 };
  const region = `${cropping}:${r.x},${r.y},${r.w},${r.h}`;
  const zoom = useEditorZoom(boxRef, fit, r, region);
  const rs = Math.min(k * zoom.z * dpr, MAX_CANVAS_PX / Math.max(area.w, area.h));
  const u = sizeUnit(nat.w, nat.h);

  const openText = (t: TextEdit | null) => {
    textRef.current = t;
    setText(t);
  };
  // The ref, not state, guards the session so a blur and a click-out in one event never commit twice.
  const finishText = (value: string) => {
    const t = textRef.current;
    if (!t) return;
    openText(null);
    commitText(t.mark, t.isNew, value);
  };

  usePointerPipeline({
    stageRef: zoom.stageRef,
    committedRef,
    liveRef,
    overlayRef,
    u,
    nat,
    area,
    rs,
    view: `${zoom.tick}|${region}|${box.w}x${box.h}`,
    editingId: text && !text.isNew ? text.mark.id : null,
    editText: (mark, isNew) => openText({ mark, isNew }),
    closeText: () => {
      const el = inputRef.current;
      if (!el) return false;
      if (el === document.activeElement) el.blur();
      else finishText(el.value);
      return true;
    },
  });

  const cw = Math.max(1, Math.round(area.w * rs));
  const ch = Math.max(1, Math.round(area.h * rs));
  const place = (b: Box) => ({ left: b.x * k, top: b.y * k, width: b.w * k, height: b.h * k });
  const stage = {
    left: fit.x - r.x * k,
    top: fit.y - r.y * k,
    width: nat.w * k,
    height: nat.h * k,
    transformOrigin: `${(r.x + r.w / 2) * k}px ${(r.y + r.h / 2) * k}px`,
    clipPath: clip ? `inset(${r.y * k}px ${(nat.w - r.x - r.w) * k}px ${(nat.h - r.y - r.h) * k}px ${r.x * k}px)` : undefined,
  };
  return (
    <div
      ref={boxRef}
      className="relative h-full w-full overflow-hidden rounded-[12px] bg-stone-900 data-[pan=grab]:cursor-grab data-[pan=grabbing]:cursor-grabbing data-[pan=grab]:[&_*]:!cursor-grab data-[pan=grabbing]:[&_*]:!cursor-grabbing"
    >
      <div ref={zoom.stageRef} className="absolute touch-none select-none" style={stage}>
        {/* Takes presses around the image for the stage, so edge handles grab on both sides and an edge drags outward. */}
        {cropping && <div className="absolute -inset-[100vmax]" />}
        {crop && <div className={clear ? "rf-capture-checker absolute" : "absolute"} style={{ ...place(crop), background: clear ? undefined : fill }} />}
        <img src={src} alt="" draggable={false} className="absolute inset-0 h-full w-full" />
        <canvas ref={committedRef} width={cw} height={ch} className="absolute" style={place(area)} />
        <canvas ref={liveRef} width={cw} height={ch} className="absolute" style={place(area)} />
        <SelectionOverlay svgRef={overlayRef} natW={nat.w} natH={nat.h} />
        {text && <TextMarkEditor key={text.mark.id} mark={text.mark} u={u} k={k} inputRef={inputRef} onCommit={finishText} />}
      </div>
    </div>
  );
}
