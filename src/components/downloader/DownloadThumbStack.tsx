import { AnimatePresence, motion, useReducedMotion } from "motion/react";

import { OVERLAY_EASE } from "../../lib/overlayMotion";

// How far each older picture sits up and left: enough to peek out past the progress ring.
const STEPS = [0, 5.4, 8];

/**
 * Round thumbnails piled on the sidebar download button, newest on top. Each older one sits a step
 * up and to the left, smaller and fainter. `srcs` is ordered newest first.
 */
export function DownloadThumbStack({ srcs, size }: { srcs: string[]; size: number }) {
  const reduce = useReducedMotion() ?? false;
  const layers = srcs.slice(0, STEPS.length);
  const transition = { duration: reduce ? 0 : 0.22, ease: OVERLAY_EASE };
  return (
    <span className="relative block" style={{ width: size, height: size }}>
      <AnimatePresence initial={false}>
        {layers
          .map((src, depth) => ({ src, depth }))
          .reverse()
          .map(({ src, depth }) => (
            <motion.span
              key={src}
              initial={{ opacity: 0, scale: 0.7, x: 0, y: 6 }}
              animate={{
                opacity: 1 - depth * 0.28,
                scale: 1 - depth * 0.1,
                x: -STEPS[depth],
                y: -STEPS[depth],
              }}
              exit={{ opacity: 0, scale: 0.7, transition }}
              transition={transition}
              // The front picture's rim is as wide as the ring, so nothing behind shows through it.
              style={{ zIndex: STEPS.length - depth, boxShadow: `0 0 0 ${depth ? 1.5 : 3.5}px var(--rf-surface-deep)` }}
              className="absolute inset-0 overflow-hidden rounded-full bg-[color:var(--rf-surface-deep)]"
            >
              <img src={src} alt="" draggable={false} className="h-full w-full object-cover" />
            </motion.span>
          ))}
      </AnimatePresence>
    </span>
  );
}
