import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";

export type SkipFlashState = { side: "left" | "right"; amount: number; id: number };

export function PlayerSkipFlash({ flash, compact = false }: { flash: SkipFlashState | null; compact?: boolean }) {
  return (
    <AnimatePresence mode="popLayout">
      {flash && (
        <motion.div
          key={`${flash.side}-${flash.id}`}
          initial={{ opacity: 0, x: flash.side === "left" ? -20 : 20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: flash.side === "left" ? -40 : 40 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className={cn(
            "pointer-events-none absolute top-1/2 z-[100] -translate-y-1/2",
            flash.side === "left" ? "left-[15%]" : "right-[15%]",
          )}
        >
          <span
            className={cn(
              "whitespace-nowrap font-black uppercase text-white",
              compact
                ? "rounded-full bg-black/60 px-2.5 py-0.5 text-[13px] tabular-nums tracking-[0.08em]"
                : "text-[clamp(1.25rem,4vw,2.5rem)] tracking-[0.2em] opacity-40",
            )}
          >
            {flash.side === "left" ? "−" : "+"}
            {flash.amount}s
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
