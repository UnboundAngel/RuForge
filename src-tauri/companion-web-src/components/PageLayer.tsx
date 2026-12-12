import { useRef, useState, type PointerEvent, type ReactNode } from "react";
import { m, useDragControls, useMotionValue, useTransform, type PanInfo } from "motion/react";
import { PUSH_TRANSITION, SHEET_CLOSE_VELOCITY } from "../motion";
import { zoomFromOrigin } from "./pageOrigin";
import { useBeneathParallax } from "./useBeneathParallax";
import { SCREEN_RADIUS } from "./sheetCard";
import "./pagelayer.css";

// The first few px decide the gesture: sideways to the right is a back swipe, anything else scrolls.
const LOCK_PX = 10;
const BACK_FRACTION = 0.35;
const ZOOM_EASE = [0.32, 0.72, 0, 1] as const;

/** A row that scrolls sideways keeps its own swipe. */
function inSideScroller(target: EventTarget, stop: Element): boolean {
  for (let el = target instanceof Element ? target : null; el && el !== stop; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true;
  }
  return false;
}

type Start = { x: number; y: number; id: number };

/**
 * One pushed page. iOS home screen apps have no system back swipe, so the whole page takes
 * one: drag right from anywhere and it follows the finger, with the page below trailing.
 */
export function DetailLayer({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const drag = useDragControls();
  const x = useMotionValue<number | string>(0);
  // Screen corners only while the page travels. They sit on a frame around the scroller: iOS clips neither border-radius nor clip-path on a scroller's own content.
  const radius = useTransform(x, (v) => (v === 0 || v === "0%" ? 0 : SCREEN_RADIUS));
  const [zoom] = useState(zoomFromOrigin);
  const engage = useBeneathParallax(ref, x, !zoom);
  const start = useRef<Start | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    start.current = e.isPrimary && !inSideScroller(e.target, e.currentTarget) ? { x: e.clientX, y: e.clientY, id: e.pointerId } : null;
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = start.current;
    if (!s || s.id !== e.pointerId) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    if (Math.abs(dx) < LOCK_PX && Math.abs(dy) < LOCK_PX) return;
    start.current = null;
    if (dx <= Math.abs(dy)) return;
    engage();
    drag.start(e);
  };
  const forget = () => {
    start.current = null;
  };
  const onDragEnd = (_: unknown, info: PanInfo) => {
    const width = ref.current?.offsetWidth ?? window.innerWidth;
    if (info.offset.x > width * BACK_FRACTION || info.velocity.x > SHEET_CLOSE_VELOCITY) onBack();
  };

  return (
    <m.div
      ref={ref}
      className="ph-layer ph-layer--page"
      style={zoom ? { x, borderRadius: radius, transformOrigin: zoom.origin } : { x, borderRadius: radius }}
      initial={zoom ? { scale: zoom.scale, opacity: 0 } : { x: "100%" }}
      animate={{ x: 0, scale: 1, opacity: 1 }}
      exit={{ x: "100%" }}
      transition={zoom ? { duration: 0.36, ease: ZOOM_EASE, opacity: { duration: 0.18 } } : PUSH_TRANSITION}
      drag="x"
      dragControls={drag}
      dragListener={false}
      dragConstraints={{ left: 0, right: 0 }}
      dragElastic={{ left: 0, right: 1 }}
      dragTransition={{ bounceStiffness: 500, bounceDamping: 50 }}
      onDragEnd={onDragEnd}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={forget}
      onPointerCancel={forget}
    >
      <div className="ph-scroll">{children}</div>
    </m.div>
  );
}
