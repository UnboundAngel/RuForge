import { useAnimate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

import { overlaySettleTransition } from "@/lib/overlayMotion";
import { unreadBadgeLabel } from "@/notifications/panelModel";
import { FlipText } from "../motion/FlipText";

const BODY =
  "M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326";
const CLAPPER = "M10.268 21a2 2 0 0 0 3.464 0";

/**
 * The bell fills when something is unread and the count hangs under it in place of the clapper, so the icon is the
 * badge. Lifts so bell and count stay centered together, and swings once when the count goes up.
 */
export function BellGlyph({ unread, open, size = 18 }: { unread: number; open: boolean; size?: number }) {
  const reduce = useReducedMotion();
  const [scope, animate] = useAnimate<HTMLSpanElement>();
  const prev = useRef(unread);
  const label = unreadBadgeLabel(unread);
  const lit = label !== "" || open;

  useEffect(() => {
    const rose = unread > prev.current;
    prev.current = unread;
    if (rose && !reduce) void animate(scope.current, { rotate: [0, 14, -10, 6, 0] }, overlaySettleTransition);
  }, [unread, reduce, animate, scope]);

  return (
    <span
      ref={scope}
      aria-hidden
      className={`relative inline-flex origin-top transition-[translate] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${lit ? "rf-bell-lit" : ""} ${label ? "-translate-y-[3px]" : ""}`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <path d={BODY} fill={lit ? "currentColor" : "none"} />
        <path d={CLAPPER} className="transition-opacity duration-200" opacity={label ? 0 : 1} />
      </svg>
      <span
        className={`absolute left-1/2 top-[calc(75%+1px)] -translate-x-1/2 font-bold leading-none tabular-nums ${label.length > 2 ? "text-[9px]" : "text-[10px]"}`}
      >
        <FlipText text={label} />
      </span>
    </span>
  );
}
