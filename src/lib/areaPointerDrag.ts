import type { PointerEvent as ReactPointerEvent } from "react";
import { clamp01 } from "./clamp";

/** Tracks a pointer drag on `e.currentTarget`, reporting the position as 0..1 fractions of its box. */
export function startAreaDrag(e: ReactPointerEvent<HTMLElement>, onPoint: (nx: number, ny: number) => void) {
  const area = e.currentTarget;
  const read = (ev: { clientX: number; clientY: number }) => {
    const r = area.getBoundingClientRect();
    onPoint(clamp01((ev.clientX - r.left) / r.width), clamp01((ev.clientY - r.top) / r.height));
  };
  e.preventDefault();
  area.setPointerCapture(e.pointerId);
  read(e);
  const end = () => {
    area.removeEventListener("pointermove", read);
    area.removeEventListener("pointerup", end);
    area.removeEventListener("pointercancel", end);
  };
  area.addEventListener("pointermove", read);
  area.addEventListener("pointerup", end);
  area.addEventListener("pointercancel", end);
}
