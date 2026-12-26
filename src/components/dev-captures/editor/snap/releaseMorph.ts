import { getMark } from "../doc/editorDocStore";
import type { InkPoint } from "../doc/markTypes";
import { liveCtx } from "../liveLayer";
import { drawMark } from "../render/drawMark";
import { progress } from "../render/ease";
import type { ToolEnv } from "../tools/index";
import type { InkMark, SnapMark } from "./shapeMark";

let stop: (() => void) | null = null;

/** Ends a morph still playing, so the next stroke owns the live canvas and the hidden set. */
export const finishReleaseMorph = () => stop?.();

/**
 * A snap on release plays its morph after the gesture's frames have stopped: the live canvas draws the blend
 * while the committed mark stays hidden, then the mark shows. Stops early if the mark leaves the doc (undo).
 */
export function playReleaseMorph(env: ToolEnv, ink: InkMark, mark: SnapMark, blend: (t: number) => InkPoint[], timing: { duration: number }) {
  finishReleaseMorph();
  const ctx = liveCtx();
  if (!ctx || !(timing.duration > 0) || typeof requestAnimationFrame === "undefined") return;
  const t0 = performance.now();
  let raf = 0;
  const clear = () => {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.restore();
  };
  const tick = () => {
    const t = progress(timing, performance.now() - t0);
    if (t >= 1 || !getMark(mark.id)) return finishReleaseMorph();
    clear();
    drawMark(ctx, { ...ink, pts: blend(t) }, env.u, true);
    raf = requestAnimationFrame(tick);
  };
  stop = () => {
    stop = null;
    cancelAnimationFrame(raf);
    clear();
    env.hide(new Set());
  };
  env.hide(new Set([mark.id]));
  raf = requestAnimationFrame(tick);
}
