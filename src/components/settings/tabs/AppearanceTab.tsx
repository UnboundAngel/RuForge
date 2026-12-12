import { useRuforgeStore } from "@/store/ruforgeStore";
import type { AppDensity } from "@/store/types";
import { AccentColorPicker } from "../AccentColorPicker";
import { IslandNotificationsSettingItem } from "../IslandNotificationsSettingItem";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsSegmented, type SegmentedOption } from "../SettingsSegmented";
import { SettingSwitch } from "../SettingSwitch";
import { SettingsTabGroup } from "./SettingsTabGroup";

const DENSITY_OPTIONS: readonly SegmentedOption<AppDensity>[] = [
  { value: "cozy", label: "Cozy" },
  { value: "compact", label: "Compact" },
];

export function AppearanceTab() {
  const accent = useRuforgeStore((s) => s.settings.accentColor);
  const density = useRuforgeStore((s) => s.settings.appDensity);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <SettingsTabGroup tab="appearance">
      <SettingsSection title="Theme">
        <SettingItem
          title="Accent Color"
          description="Primary color for buttons and highlights."
          control={
            <AccentColorPicker
              value={accent}
              onChange={(hex) => updateSetting("accentColor", hex)}
            />
          }
        />
        <SettingSwitch
          setting="legacyVideoColors"
          tone="legacy"
          title="Legacy colors in video player"
          description="Brings back the old warm brown look in the video player."
        />
        <SettingSwitch
          setting="autoHideChromeWhilePlaying"
          title="Hide bars while a video plays"
          description="More room for the video. Move your mouse to the top or left edge to bring the bars back."
        />
        <IslandNotificationsSettingItem />
        <SettingItem
          title="App density"
          description="Compact slims the title bar and side rail so you get more room."
          control={
            <SettingsSegmented
              value={density}
              options={DENSITY_OPTIONS}
              ariaLabel="App density"
              onChange={(d) => void updateSetting("appDensity", d)}
            />
          }
        />
      </SettingsSection>
    </SettingsTabGroup>
  );
}
