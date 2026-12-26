import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { currentDoc, getMark, useEditorDoc } from "./doc/editorDocStore";
import type { Box } from "./doc/markTypes";
import { buildGrid } from "./hit/gridIndex";
import { hitTop } from "./hit/hitTest";
import { bindLiveLayer } from "./liveLayer";
import { drawMark, numberSteps } from "./render/drawMark";
import type { TextMark } from "./render/textLayout";
import { paintCrop, paintSelection } from "./SelectionOverlay";
import { cropOrFull } from "./tools/crop";
import { TOOLS, type DrawLive, type Gesture, type ToolEnv, type ToolPoint } from "./tools/index";

const SLOP_PX = 6;
const DOUBLE_TAP_MS = 400;
const DOUBLE_TAP_PX = 6;
/** Predicted points further ahead of the real tip than this draw as a spur. */
const PRED_MAX_PX = 12;
const LIVE_CTX: CanvasRenderingContext2DSettings = { desynchronized: true };

export type PipelineOpts = {
  stageRef: RefObject<HTMLDivElement | null>;
  committedRef: RefObject<HTMLCanvasElement | null>;
  liveRef: RefObject<HTMLCanvasElement | null>;
  overlayRef: RefObject<SVGSVGElement | null>;
  u: number;
  nat: { w: number; h: number };
  /** What the ink canvases cover, in image px: the image plus any canvas the crop grew. */
  area: Box;
  /** Canvas px per image px. */
  rs: number;
  /** Changes whenever the stage moves or scales on screen; the stage is re-measured then. */
  view: unknown;
  /** Text mark under the open textarea; left off the committed canvas. */
  editingId: string | null;
  editText(m: TextMark, isNew: boolean): void;
  /** Ends an open text edit; true when one was open. */
  closeText(): boolean;
};

type Runtime = {
  env: ToolEnv;
  gesture: Gesture | null;
  pointerId: number;
  raf: number;
  hidden: ReadonlySet<string> | null;
  /** Predicted x, y, pressure triples of the last move, drawn once and dropped. */
  pred: number[];
  /** Client position of the previous gesture event, for the heading predictions must keep. */
  lx: number;
  ly: number;
  pt: ToolPoint;
  ox: number;
  oy: number;
  /** Screen px per image px, zoom included. */
  k: number;
  cursor: string;
  tap: { t: number; x: number; y: number; n: number };
  live: CanvasRenderingContext2D | null;
  draw: DrawLive;
};

/** Clears the canvas and leaves it scaled to image px, with its corner at the area's. */
function prep(c: HTMLCanvasElement | null, o: PipelineOpts, live = false) {
  const ctx = c?.getContext("2d", live ? LIVE_CTX : undefined);
  if (!c || !ctx) return null;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, c.width, c.height);
  ctx.setTransform(o.rs, 0, 0, o.rs, -o.area.x * o.rs, -o.area.y * o.rs);
  return ctx;
}

function redrawCommitted(rt: Runtime, o: PipelineOpts) {
  const ctx = prep(o.committedRef.current, o);
  if (!ctx) return;
  const { marks } = currentDoc();
  numberSteps(marks);
  for (const m of marks) {
    if (m.id !== o.editingId && !rt.hidden?.has(m.id)) drawMark(ctx, m, o.u);
  }
}

function paintOverlay(rt: Runtime, o: PipelineOpts) {
  const svg = o.overlayRef.current;
  if (!svg) return;
  const { selection, tool, history } = useEditorDoc.getState();
  const state = rt.gesture?.overlay?.() ?? { marks: [...selection].flatMap((id) => getMark(id) ?? []) };
  paintSelection(svg, state, o.u, rt.env.px);
  paintCrop(svg, tool === "crop" ? cropOrFull(history.present.crop, o.nat) : null, o.nat, rt.env.px);
}

function frame(rt: Runtime, o: PipelineOpts) {
  rt.raf = 0;
  rt.live = prep(o.liveRef.current, o, true);
  if (rt.live) rt.gesture?.frame?.(rt.draw, rt.pred);
  // Store selection changes paint from the subscription; frames only repaint what a gesture moves.
  if (rt.gesture?.overlay) paintOverlay(rt, o);
}

function fillPoint(rt: Runtime, e: PointerEvent): ToolPoint {
  const pt = rt.pt;
  pt.x = (e.clientX - rt.ox) / rt.k;
  pt.y = (e.clientY - rt.oy) / rt.k;
  pt.p = e.pressure || 0.5;
  pt.shift = e.shiftKey;
  pt.alt = e.altKey;
  pt.pen = e.pointerType === "pen";
  return pt;
}

/**
 * Hover reuses the stage origin and scale from the last enter, down or settle instead of forcing a layout read per
 * move. The rect includes the zoom transform, so it is the on-screen scale.
 */
function measure(rt: Runtime, stage: HTMLElement | null) {
  const r = stage?.getBoundingClientRect();
  rt.ox = r?.left ?? 0;
  rt.oy = r?.top ?? 0;
  rt.k = (r?.width ?? 0) / rt.env.nat.w;
  if (!(rt.k > 0)) return;
  rt.env.px = 1 / rt.k;
  rt.env.slop = SLOP_PX / rt.k;
}

/**
 * A mouse sends no move once it stops, so its last overshooting prediction stayed on screen as a spur past the tip;
 * mice get none. Pen and touch keep only points close ahead along the last motion.
 */
function fillPred(rt: Runtime, e: PointerEvent) {
  rt.pred.length = 0;
  const hx = e.clientX - rt.lx;
  const hy = e.clientY - rt.ly;
  rt.lx = e.clientX;
  rt.ly = e.clientY;
  if (e.pointerType === "mouse") return;
  for (const p of e.getPredictedEvents?.() ?? []) {
    const dx = p.clientX - e.clientX;
    const dy = p.clientY - e.clientY;
    if (Math.hypot(dx, dy) > PRED_MAX_PX || dx * hx + dy * hy <= 0) break;
    const q = fillPoint(rt, p);
    rt.pred.push(q.x, q.y, q.p);
  }
}

/** Pointer events report no click count, so double-clicks are counted here. */
function countTap(rt: Runtime, e: PointerEvent): number {
  const t = rt.tap;
  const near = e.timeStamp - t.t < DOUBLE_TAP_MS && Math.hypot(e.clientX - t.x, e.clientY - t.y) < DOUBLE_TAP_PX;
  t.n = near ? t.n + 1 : 1;
  t.t = e.timeStamp;
  t.x = e.clientX;
  t.y = e.clientY;
  return t.n;
}

function createRuntime(optsRef: RefObject<PipelineOpts>): Runtime {
  const rt: Runtime = {
    env: {
      u: 1,
      nat: optsRef.current.nat,
      px: 1,
      slop: SLOP_PX,
      grid: buildGrid([], 1),
      style: useEditorDoc.getState().style,
      hide(ids) {
        rt.hidden = ids;
        redrawCommitted(rt, optsRef.current);
      },
      editText: (m, isNew) => optsRef.current.editText(m, isNew),
    },
    gesture: null,
    pointerId: -1,
    raf: 0,
    hidden: null,
    pred: [],
    lx: 0,
    ly: 0,
    pt: { x: 0, y: 0, p: 0.5, shift: false, alt: false, taps: 1, pen: false },
    ox: 0,
    oy: 0,
    k: 0,
    cursor: "",
    tap: { t: -Infinity, x: 0, y: 0, n: 0 },
    live: null,
    draw(m, live = false, dx = 0, dy = 0) {
      const ctx = rt.live;
      if (!ctx) return;
      ctx.translate(dx, dy);
      drawMark(ctx, m, rt.env.u, live);
      ctx.translate(-dx, -dy);
    },
  };
  return rt;
}

/**
 * Owns all stage input. Moves only store numbers and schedule one frame; the frame redraws the live
 * canvas and the overlay. Nothing here sets React state, so a stroke costs zero React commits.
 */
export function usePointerPipeline(opts: PipelineOpts) {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const [rt] = useState(() => createRuntime(optsRef));
  const { u, nat, rs, view, editingId } = opts;
  // A resized canvas comes back blank.
  const areaKey = `${opts.area.x},${opts.area.y},${opts.area.w},${opts.area.h}`;

  useLayoutEffect(() => {
    rt.env.u = u;
    rt.env.grid = buildGrid(currentDoc().marks, u);
    redrawCommitted(rt, optsRef.current);
  }, [rt, u, rs, editingId, areaKey]);

  useLayoutEffect(() => {
    rt.env.nat = nat;
    measure(rt, optsRef.current.stageRef.current);
    paintOverlay(rt, optsRef.current);
  }, [rt, nat, view]);

  useEffect(() => {
    const stage = optsRef.current.stageRef.current;
    if (!stage) return;
    const o = () => optsRef.current;
    const schedule = () => {
      rt.raf ||= requestAnimationFrame(() => frame(rt, o()));
    };
    const setCursor = (c: string) => {
      if (c === rt.cursor) return;
      rt.cursor = c;
      stage.style.cursor = c;
    };
    const syncCursor = () => {
      const { tool, style } = useEditorDoc.getState();
      setCursor(TOOLS[tool].cursor(style.color));
    };
    const enter = () => measure(rt, stage);

    const end = (commit: boolean) => {
      const g = rt.gesture;
      if (!g) return;
      rt.gesture = null;
      cancelAnimationFrame(rt.raf);
      rt.raf = 0;
      rt.pred.length = 0;
      const hid = rt.hidden;
      rt.hidden = null;
      const v = useEditorDoc.getState().version;
      if (commit) g.onUp();
      // A commit already redrew everything; a gesture that ended with no change still owes its hidden marks.
      if (hid && v === useEditorDoc.getState().version) redrawCommitted(rt, o());
      prep(o().liveRef.current, o(), true);
      paintOverlay(rt, o());
    };

    const down = (e: PointerEvent) => {
      if (e.button !== 0 || rt.gesture || !(rt.k > 0) || (e.target as Element).closest("[data-rf-text-editor]")) return;
      if (o().closeText()) return;
      e.preventDefault();
      enter();
      const pt = fillPoint(rt, e);
      pt.taps = countTap(rt, e);
      const { tool, style } = useEditorDoc.getState();
      rt.env.style = style;
      const hit = pt.taps > 1 ? hitTop(rt.env.grid, pt.x, pt.y, rt.env.slop) : null;
      if (hit?.kind === "text") return o().editText(hit, false);
      const g = TOOLS[tool].onDown(rt.env, pt);
      if (!g) return;
      rt.gesture = g;
      rt.pointerId = e.pointerId;
      rt.lx = e.clientX;
      rt.ly = e.clientY;
      stage.setPointerCapture(e.pointerId);
      schedule();
    };

    const hover = (e: PointerEvent) => {
      const tool = TOOLS[useEditorDoc.getState().tool];
      // Before the first measure the scale is 0 and every point would be infinite.
      if (tool.hover && rt.k > 0) setCursor(tool.hover(rt.env, fillPoint(rt, e)));
    };

    const move = (e: PointerEvent) => {
      const g = rt.gesture;
      if (!g) return hover(e);
      if (e.pointerId !== rt.pointerId) return;
      const coalesced = e.getCoalescedEvents?.() ?? [];
      if (coalesced.length) for (const c of coalesced) g.onMove(fillPoint(rt, c));
      else g.onMove(fillPoint(rt, e));
      fillPred(rt, e);
      schedule();
    };

    const up = (e: PointerEvent) => {
      if (!rt.gesture || e.pointerId !== rt.pointerId) return;
      rt.gesture.onMove(fillPoint(rt, e));
      end(true);
    };
    const cancel = (e: PointerEvent) => {
      if (e.pointerId === rt.pointerId) end(false);
    };

    const unsubscribe = useEditorDoc.subscribe((s, prev) => {
      if (s.version !== prev.version) {
        // Esc, undo or delete from the shell mid-gesture leaves the gesture's start state behind; drop it.
        end(false);
        rt.env.grid = buildGrid(s.history.present.marks, rt.env.u);
        redrawCommitted(rt, o());
      }
      if (s.version !== prev.version || s.selection !== prev.selection || s.tool !== prev.tool) paintOverlay(rt, o());
      if (s.tool !== prev.tool || s.style.color !== prev.style.color) syncCursor();
    });

    const listeners: [string, (e: PointerEvent) => void][] = [
      ["pointerdown", down],
      ["pointermove", move],
      ["pointerup", up],
      ["pointercancel", cancel],
      ["lostpointercapture", cancel],
      ["pointerenter", enter],
    ];
    for (const [type, fn] of listeners) stage.addEventListener(type, fn as EventListener);
    syncCursor();
    const unbind = bindLiveLayer({ wake: schedule, ctx: () => rt.live });
    return () => {
      for (const [type, fn] of listeners) stage.removeEventListener(type, fn as EventListener);
      unsubscribe();
      unbind();
      rt.gesture = null;
      cancelAnimationFrame(rt.raf);
      rt.raf = 0;
    };
  }, [rt]);
}
