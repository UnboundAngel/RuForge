import type { ReactNode } from "react";
import { Switch } from "../ui/Switch";
import { SettingItem } from "./settingsChrome";
import { useSettingFlag, type FlagKey } from "./useSettingFlag";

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
  /** Shows the switch off while the stored value stays, for a feature the machine cannot run. */
  forcedOff?: boolean;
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
  forcedOff,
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
        <Switch checked={on && !forcedOff} disabled={disabled} muted={muted} tone={tone} onChange={flip} />
      }
    />
  );
}
