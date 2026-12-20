import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { m, useTransform, type MotionValue } from "motion/react";
import { GLIDE } from "../motion";
import { useRowSwipe } from "../motion/rowSwipe";
import { addToQueue, saveFromSwipe } from "../queueAdd";
import { useOfflineState } from "../offlineStore";
import { CircleArrowDown, RfIcon } from "./icons";
import type { CompanionItem } from "../types";
import "./swiperow.css";

// The panel stretches past the row into the list's side padding; fading it over the first few
// pixels keeps that strip from popping in grey the moment the row unlocks.
const FADE_PX = 14;

function Reveal({ side, armed, x, children }: { side: "queue" | "save"; armed: boolean; x: MotionValue<number>; children: ReactNode }) {
  const iconX = useTransform(x, (v) => -v / 2);
  const opacity = useTransform(x, (v) => Math.min(1, Math.max(0, (side === "queue" ? v : -v) / FADE_PX)));
  return (
    <m.span className={`ph-swipe-act ph-swipe-act--${side}${armed ? " is-armed" : ""}`} style={{ opacity }} aria-hidden>
      <m.span className="ph-swipe-anchor" style={{ x: iconX }}>
        {children}
      </m.span>
    </m.span>
  );
}

/** How far the row sits in from the screen edges, so the reveal can run to them. */
function bleed(el: HTMLElement) {
  const r = el.getBoundingClientRect();
  el.style.setProperty("--sw-l", `${Math.max(0, r.left)}px`);
  el.style.setProperty("--sw-r", `${Math.max(0, window.innerWidth - r.right)}px`);
}

/**
 * Spotify's track row swipes: right queues the song, left saves it to this phone (or takes a
 * saved one off), each fired on release once the row has passed the point where it lights up.
 */
type Props = {
  item: CompanionItem;
  enabled: boolean;
  /** Set to glide the row to its new place when this key (a sort) changes. */
  reorder?: string;
  /** Told when a swipe starts and settles, so a virtual list keeps this row built meanwhile. Pass a stable function. */
  onMoving?: (id: string, moving: boolean) => void;
  children: ReactNode;
};

export function SwipeRow({ item, enabled, reorder, onMoving, children }: Props) {
  const { saved, progress, queued } = useOfflineState();
  const keep = saved.has(item.id) || progress.has(item.id) || queued.has(item.id);
  const swipe = useRowSwipe(enabled, () => addToQueue(item), () => saveFromSwipe(item));
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (swipe.moving && box.current) bleed(box.current);
  }, [swipe.moving]);

  useEffect(() => {
    onMoving?.(item.id, swipe.moving);
  }, [onMoving, item.id, swipe.moving]);

  return (
    <m.div
      ref={box}
      className={`ph-swipe${swipe.moving ? " is-moving" : ""}`}
      layout={reorder === undefined ? false : "position"}
      layoutDependency={reorder}
      transition={GLIDE}
      {...swipe.handlers}
    >
      <m.div className="ph-swipe-track" style={{ x: swipe.x }}>
        <Reveal side="queue" armed={swipe.armed > 0} x={swipe.x}>
          <RfIcon name="queueAdd" size={26} />
        </Reveal>
        {children}
        <Reveal side="save" armed={swipe.armed < 0} x={swipe.x}>
          {keep ? <RfIcon name="savedFilled" size={26} /> : <CircleArrowDown size={26} strokeWidth={2} />}
        </Reveal>
      </m.div>
    </m.div>
  );
}
