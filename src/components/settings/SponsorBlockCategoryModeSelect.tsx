import { Ban, FastForward, MousePointerClick } from "lucide-react";
import type { SponsorBlockCategoryMode } from "../../sponsorBlock";
import { SettingsSelect, type SelectOption } from "./SettingsSelect";

const MODE_OPTIONS: readonly SelectOption<SponsorBlockCategoryMode>[] = [
  { value: "auto", label: "Auto-skip", icon: <FastForward size={14} strokeWidth={2.25} /> },
  { value: "button", label: "Show skip button", icon: <MousePointerClick size={14} strokeWidth={2.25} /> },
  { value: "off", label: "Disabled", icon: <Ban size={14} strokeWidth={2.25} /> },
];

export function SponsorBlockCategoryModeSelect({
  value,
  onChange,
}: {
  value: SponsorBlockCategoryMode;
  onChange: (m: SponsorBlockCategoryMode) => void;
}) {
  return <SettingsSelect value={value} options={MODE_OPTIONS} onChange={onChange} ariaLabel="SponsorBlock action" />;
}
