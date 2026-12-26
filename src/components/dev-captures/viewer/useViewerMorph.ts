import { useCallback, useMemo, useRef, type RefObject } from "react";
import { animate, motionValue } from "motion/react";
import {
  exitTransition,
  overlayFadeTransition,
  overlayPanelTransition,
  overlaySettleTransition,
} from "@/lib/overlayMotion";
import { morphFrame, type Rect } from "./viewerLayout";

type MorphFrom = { rect: Rect; radius: number } | null;

const NO_ORIGIN_SCALE = 0.96;

function toRect(r: DOMRect): Rect {
  return { x: r.x, y: r.y, w: r.width, h: r.height };
}

/** A close target counts only while it is on screen; a scrolled-off or unmounted thumb fades instead. */
export function measureTarget(el: Element | null | undefined): MorphFrom {
  if (!el?.isConnected) return null;
  const r = el.getBoundingClientRect();
  const onScreen = r.width > 2 && r.height > 2 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
  if (!onScreen) return null;
  return { rect: toRect(r), radius: parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0 };
}

/**
 * Open and close of the current slide: one progress value, written straight to the slide's outer
 * (clip box) and inner (image) elements per frame with no React render. With no thumb on screen,
 * the same value drives a fade and a small scale from the center.
 */
export function useViewerMorph(
  outerRef: RefObject<HTMLElement | null>,
  innerRef: RefObject<HTMLElement | null>,
  fitRef: RefObject<Rect>,
) {
  const p = useMemo(() => motionValue(0), []);
  const fromRef = useRef<MorphFrom>(null);
  const fadeOnlyRef = useRef(false);

  const apply = useCallback(
    (v: number) => {
      const outer = outerRef.current;
      const inner = innerRef.current;
      if (!outer || !inner) return;
      const from = fromRef.current;
      if (!from) {
        outer.style.opacity = String(v);
        if (!fadeOnlyRef.current) outer.style.transform = `scale(${NO_ORIGIN_SCALE + (1 - NO_ORIGIN_SCALE) * v})`;
        return;
      }
      const f = morphFrame(from.rect, fitRef.current!, v, from.radius);
      outer.style.transform = `translate(${f.tx}px, ${f.ty}px) scale(${f.sx}, ${f.sy})`;
      outer.style.borderRadius = f.radius;
      inner.style.transform = `scale(${f.ix}, ${f.iy})`;
    },
    [outerRef, innerRef, fitRef],
  );

  const clear = useCallback(() => {
    for (const el of [outerRef.current, innerRef.current]) {
      el?.style.removeProperty("transform");
      el?.style.removeProperty("opacity");
      el?.style.removeProperty("border-radius");
    }
  }, [outerRef, innerRef]);

  return useMemo(() => {
    const run = async (from: MorphFrom, hide: HTMLElement | null, to: 0 | 1, transition: object) => {
      fromRef.current = from;
      const prevVisibility = hide?.style.visibility ?? "";
      if (hide) hide.style.visibility = "hidden";
      p.jump(1 - to);
      apply(1 - to);
      try {
        await animate(p, to, { ...transition, onUpdate: apply });
      } finally {
        if (hide) hide.style.visibility = prevVisibility;
      }
    };
    // Reduced motion drops the travel and the scale, not the fade: the slide only cross-fades with the backdrop.
    return {
      /** Frame 0 is written before the first paint, so the slide never flashes at its fit rect. */
      open: async (from: MorphFrom, hide: HTMLElement | null, reduce: boolean | null) => {
        const morph = from && !reduce ? from : null;
        fadeOnlyRef.current = !!reduce;
        const plain = reduce ? overlayFadeTransition : overlayPanelTransition;
        await run(morph, morph ? hide : null, 1, morph ? overlaySettleTransition : plain);
        clear();
      },
      close: (from: MorphFrom, hide: HTMLElement | null, reduce: boolean | null) => {
        fadeOnlyRef.current = !!reduce;
        return run(reduce ? null : from, reduce ? null : hide, 0, exitTransition(null, reduce ? overlayFadeTransition : overlayPanelTransition));
      },
      stop: () => p.stop(),
    };
  }, [p, apply, clear]);
}
