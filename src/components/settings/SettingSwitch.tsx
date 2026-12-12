import type { ReactNode } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RuforgeSettings } from "@/store/types";
import { Switch } from "../ui/Switch";
import { SettingItem } from "./settingsChrome";

type FlagKey = {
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

type SettingSwitchProps = {
  setting: FlagKey;
  title: string;
  description: string;
  keywords?: string;
  icon?: ReactNode;
  anchor?: string;
  defaultOn?: boolean;
  /** Depends on another setting that is off: dimmed and not clickable. */
  disabled?: boolean;
  /** Stored but has no effect right now. */
  muted?: boolean;
  tone?: "legacy";
  onToggle?: (next: boolean) => void;
};

/** A settings row bound to one boolean setting; the whole row toggles it. */
export function SettingSwitch({
  setting,
  defaultOn,
  disabled,
  muted,
  tone,
  onToggle,
  ...row
}: SettingSwitchProps) {
  const [on, toggle] = useSettingFlag(setting, defaultOn);
  // Not `onToggle?.(toggle())`: optional call skips evaluating its arguments when onToggle is absent.
  const flip = () => {
    const next = toggle();
    onToggle?.(next);
  };
  return (
    <SettingItem
      {...row}
      active={on && !disabled}
      onClick={disabled ? undefined : flip}
      control={
        <Switch checked={on} disabled={disabled} muted={muted} tone={tone} onChange={flip} />
      }
    />
  );
}
