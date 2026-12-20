import { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { exitTransition, motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { pauseAllDownloads, startWaitingDownloads } from "@/store/downloadQueue/queueRunControl";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RailQueueMode as Mode } from "./downloaderState";

const GLYPHS = {
  play: <Play size={7} strokeWidth={0} fill="currentColor" className="translate-x-[0.5px]" />,
  pause: <Pause size={7} strokeWidth={0} fill="currentColor" />,
};

/**
 * The count badge on the sidebar download chip. Idle queues show a play glyph that starts them; a running queue
 * shows its count, which turns into a pause glyph under the pointer. Sits beside the chip's button, never inside
 * it, so its click never also expands the downloads.
 */
export function RailQueueBadge({ count, mode }: { count: number; mode: Mode }) {
  const reduce = useReducedMotion();
  const [hover, setHover] = useState(false);
  if (count <= 1 && mode !== "start") return null;

  const glyph = mode === "start" ? "play" : mode === "pause" && hover ? "pause" : "count";
  const tooltip = mode === "start" ? "Start downloads" : mode === "pause" ? "Pause downloads" : undefined;
  const motionProps = {
    initial: { opacity: 0, scale: 0.6 },
    animate: { opacity: 1, scale: 1, transition: motionDuration(reduce, overlayPanelTransition) },
    exit: { opacity: 0, scale: 0.6, transition: exitTransition(reduce, overlayPanelTransition) },
  };

  return (
    <button
      type="button"
      tabIndex={mode ? 0 : -1}
      data-tooltip={tooltip}
      data-tooltip-side="right"
      aria-label={tooltip}
      aria-hidden={mode ? undefined : true}
      onClick={() => {
        const get = useRuforgeStore.getState;
        void (mode === "start" ? startWaitingDownloads(get) : pauseAllDownloads(get));
      }}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className={`absolute bottom-[calc(50%-20.5px)] right-[calc(50%-20.5px)] z-10 grid h-[15px] min-w-[15px] place-items-center rounded-full bg-[color:var(--accent)] px-1 text-[8px] font-black leading-none tabular-nums text-stone-950 before:absolute before:-inset-1.5 before:content-[''] ${
        mode ? "transition-transform duration-150 hover:scale-110 active:scale-95" : "pointer-events-none"
      }`}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={glyph} className="grid place-items-center" {...motionProps}>
          {glyph === "count" ? (count > 99 ? "99+" : count) : GLYPHS[glyph]}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
