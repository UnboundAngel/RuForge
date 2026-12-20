import { motion, AnimatePresence } from "motion/react";

/** YouTube-style hold-to-speed badge. */
export function SpeedHoldIndicator({ side }: { side: "left" | "right" | null }) {
  return (
    <AnimatePresence>
      {side && (
        <motion.div
          initial={{ opacity: 0, y: -8, x: "-50%", scale: 0.96 }}
          animate={{ opacity: 1, y: 0, x: "-50%", scale: 1 }}
          exit={{ opacity: 0, y: -8, x: "-50%", scale: 0.96 }}
          transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
          className="absolute top-20 left-1/2 z-[100] flex items-center gap-2 rounded-full bg-black/75 py-1.5 pl-3.5 pr-3 shadow-[0_2px_10px_rgba(0,0,0,0.35)] pointer-events-none"
        >
          <span className="text-[13px] font-semibold tabular-nums text-white">
            {side === "right" ? "2×" : "0.5×"}
          </span>
          <span className="flex items-center" aria-hidden>
            {[0, 1, 2].map((i) => (
              <motion.svg
                key={i}
                viewBox="0 0 8 10"
                className="h-2.5 w-2 -ml-px fill-white first:ml-0"
                initial={{ opacity: 0.25 }}
                animate={{ opacity: [0.25, 1, 0.25] }}
                transition={{
                  duration: side === "right" ? 0.9 : 1.8,
                  repeat: Infinity,
                  delay: i * (side === "right" ? 0.15 : 0.3),
                  ease: "easeInOut",
                }}
              >
                <path d="M0 0.8v8.4a.6.6 0 0 0 .9.5l6.6-4.2a.6.6 0 0 0 0-1L.9.3A.6.6 0 0 0 0 .8z" />
              </motion.svg>
            ))}
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
