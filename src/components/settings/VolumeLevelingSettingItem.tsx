import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { VolumeLevelingMode } from "@/store/types";
import { SettingItem } from "./settingsChrome";
import { VolumeLevelingMeasurePopover } from "./VolumeLevelingMeasurePopover";

const MODES: { id: VolumeLevelingMode; label: string }[] = [
  { id: "off", label: "OFF" },
  { id: "file", label: "PER FILE" },
  { id: "dynamic", label: "SMOOTH" },
];

const DESCRIPTIONS: Record<VolumeLevelingMode, string> = {
  off: "Every file plays at its own recorded loudness.",
  file: "Brings every video and song to the same overall loudness, so you stop changing the volume between files.",
  dynamic:
    "Brings every file to the same loudness and also evens out loud and quiet stretches inside it, like a quiet talk cutting to a loud clip.",
};

export function VolumeLevelingSettingItem() {
  const mode = useRuforgeStore((s) => s.settings.volumeLeveling ?? "dynamic");
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const reduceMotion = useReducedMotion();
  return (
    <SettingItem
      title="Volume leveling"
      anchor="volume-leveling"
      description={DESCRIPTIONS[mode]}
      active={mode !== "off"}
      control={
        <div className="flex p-1.5 bg-[color:var(--rf-set-well)] rounded-2xl shadow-[inset_0_2px_8px_rgba(0,0,0,0.6)] border border-white/5">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => updateSetting("volumeLeveling", m.id)}
              className={`relative px-4 py-2 rounded-xl text-[10px] font-black tracking-widest whitespace-nowrap transition-colors duration-300 ${
                mode === m.id ? "text-[color:var(--rf-set-on-accent)]" : "text-stone-600 hover:text-stone-400"
              }`}
            >
              {mode === m.id && (
                <motion.div
                  layoutId="activeVolumeLeveling"
                  className="absolute inset-0 bg-[color:var(--accent)] rounded-xl z-0"
                  transition={{ type: "spring", stiffness: 500, damping: 35 }}
                />
              )}
              <span className="relative z-10">{m.label}</span>
            </button>
          ))}
          <AnimatePresence initial={false}>
            {mode !== "off" ? (
              <motion.div
                key="measure"
                initial={{ width: 0, opacity: 0 }}
                animate={{ width: "auto", opacity: 1 }}
                exit={{ width: 0, opacity: 0 }}
                transition={motionDuration(reduceMotion, overlayPanelTransition)}
                className="flex items-center overflow-hidden"
              >
                <span className="mx-1.5 h-4 w-px shrink-0 bg-white/10" aria-hidden />
                <VolumeLevelingMeasurePopover />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      }
    />
  );
}
