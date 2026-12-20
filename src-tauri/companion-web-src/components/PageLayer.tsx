import { useRef, useState, type ReactNode } from "react";
import { m } from "motion/react";
import { pushedPageMotion, useOpenDrive, useReduced, useTaskCard, zoomFromOrigin } from "../motion";
import "./pagelayer.css";

/**
 * One pushed page. iOS home screen apps have no system back swipe, so the whole page takes
 * one: drag right from anywhere and it follows the finger over the darkened page below.
 */
export function DetailLayer({ onBack, children }: { onBack: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const driven = useOpenDrive(onBack);
  const [opened] = useState(zoomFromOrigin);
  const zoom = driven ? null : opened;
  const reduce = useReduced();
  const card = useTaskCard(ref, onBack, zoom !== null, driven);
  const motionProps = pushedPageMotion(zoom, reduce, card.swiped, driven !== null);

  return (
    <>
      <m.span className="ph-layer-dim" style={{ opacity: card.dim }} aria-hidden />
      <m.div
        ref={ref}
        className="ph-layer ph-layer--page"
        style={zoom ? { x: card.x, transformOrigin: zoom.origin } : { x: card.x }}
        {...motionProps}
        {...card.dragProps}
        {...card.lock}
      >
        <div className="ph-scroll">{children}</div>
      </m.div>
    </>
  );
}
