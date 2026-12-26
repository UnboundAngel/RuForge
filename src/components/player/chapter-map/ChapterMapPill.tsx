import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronUp } from "@/components/icons/blade/icons";
import { useMusicMenuEscape, useMusicMenuOutsideDismiss } from "@/components/music/musicMenuUi";
import { placeMusicFloatingMenu } from "@/components/music/musicMenuPlacement";
import { exitTransition, motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { PlayerBarTextBubble } from "../PlayerBarCluster";
import { ChapterMapPanel, type ChapterMapProps } from "./ChapterMapPanel";

const MAP_WIDTH = 288;

/** Panel left edge relative to the pill: centered on it, slid back inside the window near an edge. */
function useCenteredLeft(open: boolean, anchorRef: RefObject<HTMLElement | null>): number {
  const [left, setLeft] = useState(0);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = anchorRef.current?.getBoundingClientRect();
      if (!r) return;
      setLeft(placeMusicFloatingMenu(r.left + r.width / 2 - MAP_WIDTH / 2, r.top, MAP_WIDTH, 0).left - r.left);
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, anchorRef]);
  return left;
}

/**
 * The chapter name beside the time; a click opens the chapter map above it. Renders in place
 * rather than portaled so it still shows when the player is fullscreen on its own element.
 */
export function ChapterMapPill({
  open,
  onOpenChange,
  ...map
}: ChapterMapProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  const reduce = useReducedMotion();
  const wrapRef = useRef<HTMLDivElement>(null);
  const left = useCenteredLeft(open, wrapRef);
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  useMusicMenuEscape(open, close);
  useMusicMenuOutsideDismiss(open, wrapRef, close);
  // The pill leaves with the chapters (a new file); the player must not keep its bar pinned for a closed map.
  useEffect(() => close, [close]);

  const title = map.chapters[map.activeIndex]?.title ?? "";
  const seek = (t: number) => {
    close();
    map.onSeek(t);
  };

  return (
    <div ref={wrapRef} className="relative hidden min-w-0 sm:inline-flex">
      <PlayerBarTextBubble className="max-w-[220px]" expanded={open} onClick={() => onOpenChange(!open)}>
        <span className="truncate">{title}</span>
        <ChevronUp className={`ml-0.5 h-4 w-4 shrink-0 transition-transform duration-150 ${open ? "rotate-180" : ""}`} />
      </PlayerBarTextBubble>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: motionDuration(reduce, overlayPanelTransition) }}
            exit={{ opacity: 0, y: 8, scale: 0.98, transition: exitTransition(reduce, overlayPanelTransition) }}
            className="absolute bottom-full z-[110] mb-2 origin-bottom"
            style={{ left, width: MAP_WIDTH }}
          >
            <ChapterMapPanel {...map} onSeek={seek} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
