import { useEffect, useRef } from "react";
import type { MotionValue } from "motion/react";
import { BOW_HOVER, drawBow, poseAt } from "./bowRibbon";

export { BOW_HOVER };

const W = 224;
const H = 186;
const KNOT = { x: 112, y: 70 };
const TAG = { x: 144, y: 128 };

/** Satin ribbon bow drawn every frame from its curves, so a pull feeds the loops out into the tails. */
export function PresentBow({ progress, idle }: { progress: MotionValue<number>; idle: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const idleRef = useRef(idle);
  idleRef.current = idle;

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    el.width = W * dpr;
    el.height = H * dpr;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = 0;
    let clock = 0;
    let last = performance.now();
    let drawn = "";
    const tick = (now: number) => {
      // Idle time only advances while waiting, so letting go never snaps the wobble to a new phase.
      if (idleRef.current && !still) clock += (now - last) / 1000;
      last = now;
      const p = progress.get();
      const key = `${p.toFixed(4)}|${clock.toFixed(3)}`;
      if (key !== drawn) {
        drawn = key;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const pose = poseAt(p, clock, KNOT, !still);
        drawBow(ctx, pose, TAG);
        el.style.opacity = String(pose.alpha);
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [progress]);

  return <canvas ref={canvas} width={W} height={H} className="rf-bow block" aria-hidden />;
}
