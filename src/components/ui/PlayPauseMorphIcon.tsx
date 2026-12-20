import { motion, useReducedMotion } from "motion/react";
import { OVERLAY_EASE } from "@/lib/overlayMotion";
import { cn } from "@/lib/utils";

type Props = {
  playing: boolean;
  size?: number;
  className?: string;
};

const SHAPES = {
  pause: ["M25 20 L42 20 L42 80 L25 80 Z", "M58 20 L75 20 L75 80 L58 80 Z"],
  play: ["M30 20 L76 46 L78 50 L30 50 Z", "M30 50 L78 50 L76 54 L30 80 Z"],
} as const;

// The morph runs through motion, which writes the path's `d` attribute each frame. WebKitGTK has
// no CSS `d` property, so a `style={{ d: path() }}` morph left every glyph empty on Linux.
export function PlayPauseMorphIcon({ playing, size = 24, className }: Props) {
  const reduceMotion = useReducedMotion();
  const transition = { duration: reduceMotion ? 0 : 0.2, ease: OVERLAY_EASE };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      className={cn("shrink-0 overflow-visible", className)}
      aria-hidden
    >
      {SHAPES[playing ? "pause" : "play"].map((d, i) => (
        <motion.path
          key={i}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={6}
          strokeLinejoin="round"
          initial={false}
          animate={{ d }}
          transition={transition}
        />
      ))}
    </svg>
  );
}
