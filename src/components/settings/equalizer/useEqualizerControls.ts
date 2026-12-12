import { useMemo } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { draftEqualizer } from "@/playback/equalizer/eqDraftChannel";
import {
  eqCurveOf,
  eqCustomFrom,
  eqPreset,
  eqResetTarget,
  eqSettingsLabel,
  type EqPresetKey,
  type EqualizerSettings,
} from "@/playback/equalizer/eqPresets";

/** Everything the Settings row and the player bar popover need to drive the equalizer the same way. */
export function useEqualizerControls() {
  const eq = useRuforgeStore((s) => s.settings.equalizer);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const save = (next: EqualizerSettings) => updateSetting("equalizer", next);
  const set = (next: Partial<EqualizerSettings>) => save({ ...eq, ...next });

  // Memoized so the curve editor only glides when the settings actually change.
  const gains = useMemo(() => eqCurveOf(eq), [eq]);
  const preset = eqPreset(eq.preset);
  const compress = preset?.compress === true;

  return {
    eq,
    gains,
    label: eqSettingsLabel(eq),
    canReset: eq.preset !== "flat",
    /** Something to compare against: a curve that is not flat, or Night Mode's compressor. */
    audible: compress || gains.some((g) => g !== 0),
    compress,
    scalable: preset != null && preset.id !== "flat",
    setEnabled: (enabled: boolean) => set({ enabled }),
    // Picking a style is asking to hear it, so it also turns the equalizer on.
    pick: (key: EqPresetKey) => set({ preset: key, enabled: true }),
    setLevel: (level: number) => set({ level, enabled: true }),
    reset: () => save(eqResetTarget(eq)),
    draft: (custom: number[]) => draftEqualizer(eqCustomFrom(eq, custom)),
    commit: (custom: number[]) => save(eqCustomFrom(eq, custom)),
  };
}
