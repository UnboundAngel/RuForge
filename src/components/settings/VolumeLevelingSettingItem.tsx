import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { motionDuration, overlayPanelTransition } from "@/lib/overlayMotion";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { VolumeLevelingMode } from "@/store/types";
import { SettingItem } from "./settingsChrome";
import { SettingsSegmented, type SegmentedOption } from "./SettingsSegmented";
import { VolumeLevelingMeasurePopover } from "./VolumeLevelingMeasurePopover";

const MODES: SegmentedOption<VolumeLevelingMode>[] = [
  { value: "off", label: "Off" },
  { value: "file", label: "Per file" },
  { value: "dynamic", label: "Smooth" },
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
        <SettingsSegmented
          value={mode}
          options={MODES}
          onChange={(next) => updateSetting("volumeLeveling", next)}
          ariaLabel="Volume leveling"
        >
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
        </SettingsSegmented>
      }
    />
  );
}
