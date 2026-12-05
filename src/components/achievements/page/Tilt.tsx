import { useRef, type PointerEvent, type ReactNode } from "react";
import { useReducedMotion } from "framer-motion";

const VARS = ["--rx", "--ry", "--amt", "--cx", "--ca"] as const;

/** Tilts its child toward the mouse; the face's `.ach-chrome` layer reads the same vars to catch the light. */
export function Tilt({ children, className = "" }: { children: ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  // Writes straight to the element: a React render per pointer move would repaint the canvas faces.
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || reduce || e.pointerType !== "mouse") return;
    const r = el.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * 2 - 1;
    const py = ((e.clientY - r.top) / r.height) * 2 - 1;
    el.dataset.moving = "";
    el.style.setProperty("--ry", `${(px * 7).toFixed(2)}deg`);
    el.style.setProperty("--rx", `${(-py * 6).toFixed(2)}deg`);
    el.style.setProperty("--amt", (Math.min(1, Math.hypot(px, py)) * 0.9).toFixed(3));
    el.style.setProperty("--cx", `${(42 - px * 30).toFixed(1)}%`);
    el.style.setProperty("--ca", `${(112 + py * 22).toFixed(1)}deg`);
  };
  const leave = () => {
    const el = ref.current;
    if (!el) return;
    delete el.dataset.moving;
    for (const k of VARS) el.style.removeProperty(k);
  };

  return (
    <div ref={ref} className={`ach-tilt ${className}`} onPointerMove={move} onPointerLeave={leave}>
      {children}
    </div>
  );
}

/** The chrome sheen and rim a tilted face shows; place it inside the face so it clips to the corners. */
export function TiltChrome() {
  return (
    <>
      <div className="ach-chrome" />
      <div className="ach-rim" />
    </>
  );
}
