import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RuforgeSettings } from "@/store/types";

export type FlagKey = {
  [K in keyof RuforgeSettings]-?: NonNullable<RuforgeSettings[K]> extends boolean ? K : never;
}[keyof RuforgeSettings];

/** Reads a boolean setting; `defaultOn` treats a missing value as on. Returns the value and a toggle. */
export function useSettingFlag(key: FlagKey, defaultOn = false): [boolean, () => boolean] {
  const on = useRuforgeStore((s) => (defaultOn ? s.settings[key] !== false : s.settings[key] === true));
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return [
    on,
    () => {
      void updateSetting(key, !on);
      return !on;
    },
  ];
}
