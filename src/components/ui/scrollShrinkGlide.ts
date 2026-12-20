import { animate } from "motion/react";
import { overlaySettleTransition } from "@/lib/overlayMotion";

/**
 * WebKit leaves scrollTop past the new end when content shrinks, showing blank space, and a plain
 * clamp snaps. A hidden 1px holder keeps the range open just below the viewport while scrollTop
 * eases down to the real end, so the view settles instead of jumping. The user scrolling or
 * grabbing anything inside ends it at once.
 */
export function glideIntoRange(el: HTMLElement, limit: number, onDone: () => void): () => void {
  const hold = document.createElement("div");
  hold.setAttribute("aria-hidden", "true");
  hold.style.cssText =
    "position:absolute;left:0;width:1px;height:1px;pointer-events:none;visibility:hidden";
  const place = (top: number) => {
    hold.style.top = `${top + el.clientHeight - 1}px`;
  };
  place(el.scrollTop);
  el.appendChild(hold);

  let ended = false;
  let controls: { stop: () => void } | null = null;
  const finish = () => {
    if (ended) return;
    ended = true;
    controls?.stop();
    el.removeEventListener("wheel", finish);
    el.removeEventListener("pointerdown", finish);
    hold.remove();
    onDone();
  };
  el.addEventListener("wheel", finish, { passive: true });
  el.addEventListener("pointerdown", finish);
  controls = animate(el.scrollTop, limit, {
    ...overlaySettleTransition,
    onUpdate: (v) => {
      place(v);
      el.scrollTop = v;
    },
    onComplete: finish,
  });
  return finish;
}
