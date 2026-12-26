import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { listDevCaptures } from "@/lib/devCaptureIpc";
import { trashDevCapturesWithUndo } from "@/lib/devCaptureTrash";
import {
  closeDevCaptureViewer,
  finishCloseDevCaptureViewer,
  markDevCaptureViewerOpen,
  navigateDevCapture,
  refreshDevCaptureViewerList,
  setDevCaptureViewerMode,
  useDevCaptureViewer,
} from "@/lib/devCaptureViewerStore";
import { DEV_CAPTURES_CHANGED_EVENT } from "@/lib/devCapturesEvents";
import { isDevCaptureClip, type DevCaptureEntry } from "@/lib/devCapturesTypes";
import { exitTransition, overlayFadeTransition, overlayPanelTransition, motionDuration } from "@/lib/overlayMotion";
import type { HotkeyChord } from "@/lib/hotkeys";
import { OVERLAY_Z_CLASS } from "@/lib/overlayZIndex";
import { CaptureEditor } from "../editor/CaptureEditor";
import { setTool } from "../editor/doc/editorDocStore";
import { toolForChord } from "../editor/keymap";
import { useViewerInput } from "./useViewerInput";
import { useViewerKeys } from "./useViewerKeys";
import { measureTarget, useViewerMorph } from "./useViewerMorph";
import { useViewerZoom } from "./useViewerZoom";
import { ViewerCounter } from "./ViewerCounter";
import { fitRect, WINDOW_CONTROLS_RESERVE_PX, type Rect, type Size } from "./viewerLayout";
import { viewerActionFor, type ViewerAction } from "./viewerKeymap";
import { ViewerStage } from "./ViewerStage";
import { copyCapture, ViewerTopBar } from "./ViewerTopBar";
import "../../../styles/capture-viewer.css";

/** Only the origin's aspect is known before the PNG loads; a size this large fits by aspect alone. */
const HINT_WIDTH = 4000;

function useViewSize(active: boolean): Size {
  const [view, setView] = useState<Size>(() => ({ w: innerWidth, h: innerHeight }));
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const onResize = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setView({ w: innerWidth, h: innerHeight });
      });
    };
    onResize();
    addEventListener("resize", onResize);
    return () => {
      removeEventListener("resize", onResize);
      cancelAnimationFrame(frame);
    };
  }, [active]);
  return view;
}

function closeTarget(name: string, originName: string | null, originEl: Element | null | undefined) {
  const grid = document.querySelector(`[data-rf-capture-name="${CSS.escape(name)}"]`);
  grid?.scrollIntoView({ block: "nearest" });
  const fromGrid = measureTarget(grid);
  if (fromGrid) return { from: fromGrid, el: grid as HTMLElement };
  const fromOrigin = name === originName ? measureTarget(originEl) : null;
  return { from: fromOrigin, el: fromOrigin ? (originEl as HTMLElement) : null };
}

const toRect = (r: DOMRect): Rect => ({ x: r.x, y: r.y, w: r.width, h: r.height });

export function DevCaptureViewerHost() {
  const { open, phase, mode, list, index, origin, originName, originSnap } = useDevCaptureViewer();
  const reduce = useReducedMotion();
  const view = useViewSize(open);
  const [dims, setDims] = useState<ReadonlyMap<string, Size>>(() => new Map());
  const [copied, setCopied] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  const returnFocusRef = useRef<Element | null>(null);
  const current: DevCaptureEntry | undefined = list[index];
  const closing = phase === "closing";

  const fitFor = useCallback(
    (entry: DevCaptureEntry) => {
      const hint = entry.name === originName && originSnap?.aspect ? { w: HINT_WIDTH, h: HINT_WIDTH / originSnap.aspect } : null;
      return fitRect(dims.get(entry.name) ?? hint, view, devicePixelRatio || 1);
    },
    [dims, view, originName, originSnap],
  );
  const fit = current ? fitFor(current) : { x: 0, y: 0, w: 1, h: 1 };
  const fitRef = useRef(fit);
  fitRef.current = fit;

  const onDims = useCallback((name: string, size: Size) => {
    if (size.w <= 0 || size.h <= 0) return;
    setDims((prev) => {
      const old = prev.get(name);
      if (old && old.w === size.w && old.h === size.h) return prev;
      return new Map(prev).set(name, size);
    });
  }, []);

  const zoom = useViewerZoom(fit, current ? (dims.get(current.name) ?? null) : null, current?.name ?? null);
  const { reset: resetZoom, layerRef } = zoom;
  const morph = useViewerMorph(outerRef, innerRef, fitRef);
  const refs = useMemo(() => ({ layer: layerRef, outer: outerRef, inner: innerRef }), [layerRef]);

  const nav = useCallback(
    (to: number) => {
      resetZoom();
      navigateDevCapture(to);
    },
    [resetZoom],
  );
  const step = useCallback((delta: -1 | 1) => nav(useDevCaptureViewer.getState().index + delta), [nav]);
  const trash = useCallback(() => {
    if (current) void trashDevCapturesWithUndo([current.name]);
  }, [current]);
  const edit = useCallback(() => {
    if (!current || isDevCaptureClip(current.name)) return;
    resetZoom();
    setDevCaptureViewerMode("edit");
  }, [current, resetZoom]);

  const run = (a: ViewerAction) => {
    const clip = current != null && isDevCaptureClip(current.name);
    const video = rootRef.current?.querySelector<HTMLVideoElement>('[data-rf-viewer-slide="0"] video');
    const actions: Record<ViewerAction, () => void> = {
      prev: () => step(-1),
      next: () => step(1),
      first: () => nav(0),
      last: () => nav(list.length - 1),
      close: closeDevCaptureViewer,
      edit,
      copy: () => current && !clip && void copyCapture(current.name, setCopied),
      trash,
      play: () => video && void (video.paused ? video.play() : video.pause()),
      fit: zoom.reset,
      actual: () => !clip && zoom.actualSize(),
    };
    actions[a]();
  };

  const onKey = (chord: HotkeyChord, repeat: boolean) => {
    const a = viewerActionFor(chord, repeat);
    const tool = a === "edit" ? toolForChord(chord) : null;
    if (tool) setTool(tool);
    if (a) run(a);
    return a != null;
  };

  const viewing = open && mode === "view" && !closing;
  const editing = open && mode === "edit" && !closing && current != null && !isDevCaptureClip(current.name);
  const natural = current ? dims.get(current.name) : undefined;
  useViewerKeys(viewing, rootRef, onKey);
  const input = useViewerInput(viewing, rootRef, stageRef, zoom, step);

  // Open: frame 0 of the morph lands before the first paint, so nothing flashes at the fit rect.
  useLayoutEffect(() => {
    if (!open || phase !== "opening") return;
    returnFocusRef.current = document.activeElement;
    rootRef.current?.focus({ preventScroll: true });
    setDims(new Map());
    const from = originSnap ? { rect: toRect(originSnap.rect), radius: originSnap.radius } : null;
    void morph.open(from, (origin?.el as HTMLElement | undefined) ?? null, reduce).then(markDevCaptureViewerOpen, finishCloseDevCaptureViewer);
  }, [open, phase, origin, originSnap, morph, reduce]);

  // An open store with nothing to show would leave the title bar stripped behind an invisible viewer.
  const stranded = open && !current;
  useEffect(() => {
    if (stranded) finishCloseDevCaptureViewer();
  }, [stranded]);

  useEffect(() => {
    if (!closing) return;
    morph.stop();
    resetZoom();
    const s = useDevCaptureViewer.getState();
    const target = closeTarget(s.list[s.index]?.name ?? "", originName, origin?.el);
    const done = () => {
      finishCloseDevCaptureViewer();
      const back = returnFocusRef.current;
      if (back instanceof HTMLElement && back.isConnected) back.focus({ preventScroll: true });
    };
    void morph.close(target.from, target.el, reduce).then(done, done);
  }, [closing, morph, resetZoom, originName, origin, reduce]);

  useEffect(() => {
    if (!open) return;
    const onChanged = () => void listDevCaptures().then(refreshDevCaptureViewerList, () => {});
    addEventListener(DEV_CAPTURES_CHANGED_EVENT, onChanged);
    return () => removeEventListener(DEV_CAPTURES_CHANGED_EVENT, onChanged);
  }, [open]);

  if (!open || !current) return null;

  // Opacity only, so it keeps its timing under reduced motion and matches the slide's fade there.
  const fade = closing ? exitTransition(null, overlayFadeTransition) : overlayFadeTransition;
  const chrome = (y: number) => ({
    initial: { opacity: 0, y },
    animate: { opacity: closing ? 0 : 1, y: 0 },
    exit: { opacity: 0, transition: exitTransition(reduce, overlayFadeTransition) },
    transition: closing ? fade : { ...motionDuration(reduce, overlayPanelTransition), delay: reduce ? 0 : 0.08 },
  });

  return createPortal(
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Bug screenshot viewer"
      tabIndex={-1}
      className={`fixed inset-0 ${OVERLAY_Z_CLASS.captureViewer} outline-none`}
      data-rf-capture-viewer={phase}
      {...input.backdrop}
    >
      <motion.div className="rf-capture-viewer-backdrop absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: closing ? 0 : 1 }} transition={fade} />
      {/* Isolated so slide z-indexes stay inside it; leaked out, they cover the editor stage and chrome. */}
      <div ref={stageRef} className="absolute inset-0 isolate" data-rf-viewer-stage>
        <ViewerStage
          list={editing ? [current] : list}
          index={editing ? 0 : index}
          fitFor={fitFor}
          view={view}
          originName={originName}
          originSrc={originSnap?.src ?? null}
          opening={phase === "opening"}
          closing={closing}
          zoomed={zoom.zoomed}
          refs={refs}
          pointer={input.pointer}
          onDims={onDims}
          onNav={nav}
        />
      </div>
      <div data-tauri-drag-region className="absolute left-0 top-0 h-10" style={{ right: WINDOW_CONTROLS_RESERVE_PX }} />
      <AnimatePresence>
        {editing ? null : (
          <motion.div key="top" className="rf-capture-viewer-chrome absolute inset-x-0 top-0" {...chrome(-6)}>
            <ViewerTopBar entry={current} copied={copied} setCopied={setCopied} onTrash={trash} onEdit={edit} onClose={closeDevCaptureViewer} />
          </motion.div>
        )}
        {editing ? null : (
          <motion.div key="counter" className="rf-capture-viewer-chrome absolute inset-x-0 bottom-0" {...chrome(6)}>
            <ViewerCounter index={index} total={list.length} onNav={nav} />
          </motion.div>
        )}
        {editing && natural ? <CaptureEditor key={current.name} entry={current} fit={fit} rootRef={rootRef} /> : null}
      </AnimatePresence>
    </div>,
    // Inside the isolated window shell, with Settings and the toast host, so the Undo toast stacks above it.
    document.querySelector<HTMLElement>(".rf-main-window-shell") ?? document.body,
  );
}
