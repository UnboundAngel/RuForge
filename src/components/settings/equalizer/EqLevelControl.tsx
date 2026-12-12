import { EQ_LEVELS } from "@/playback/equalizer/eqPresets";
import { SettingsSegmented } from "../SettingsSegmented";

const OPTIONS = EQ_LEVELS.map((l, i) => ({ value: i, label: l.label }));

export function EqLevelControl({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (level: number) => void;
  /** Custom and Flat have nothing to scale, so the control fades out but keeps its place. */
  disabled: boolean;
}) {
  return <SettingsSegmented value={value} options={OPTIONS} onChange={onChange} ariaLabel="Strength" hidden={disabled} />;
}
