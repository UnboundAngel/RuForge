import { useRuforgeStore } from "@/store/ruforgeStore";
import { DiscordPresenceSettings } from "../DiscordPresenceSettings";
import { SettingsSelect, type SelectOption } from "../SettingsSelect";
import { SettingSwitch } from "../SettingSwitch";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsTabGroup } from "./SettingsTabGroup";

const STORAGE_LIMIT_OPTIONS: readonly SelectOption<number>[] = [10, 25, 50, 100, 250].map(
  (gb) => ({ value: gb, label: `${gb} GB` }),
);

export function GeneralTab() {
  const storageLimitGB = useRuforgeStore((s) => s.settings.storageLimitGB);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const setSettingsTab = useRuforgeStore((s) => s.setSettingsTab);
  return (
    <SettingsTabGroup tab="general">
      <SettingsSection title="Storage">
        <SettingItem
          title="Storage Limit"
          description="Maximum space RuForge can use for internal media."
          control={
            <SettingsSelect
              value={storageLimitGB}
              options={STORAGE_LIMIT_OPTIONS}
              ariaLabel="Storage limit"
              onChange={(gb) => void updateSetting("storageLimitGB", gb)}
            />
          }
        />
      </SettingsSection>
      <SettingsSection title="System">
        <SettingSwitch
          setting="launchAtStartup"
          title="Launch at Startup"
          description="Opens RuForge when you sign in to your PC."
        />
        <SettingSwitch
          setting="minimizeToTray"
          title="System Tray"
          description="Minimize the app to the system tray instead of closing it."
        />
      </SettingsSection>
      <DiscordPresenceSettings />
      <SettingsSection title="Developer">
        <SettingSwitch
          setting="showDebuggingSettings"
          title="Debugging settings"
          description="Shows a Debugging tab with developer tools."
          onToggle={(on) => {
            if (!on && useRuforgeStore.getState().settingsTab === "debugging") setSettingsTab("general");
          }}
        />
      </SettingsSection>
    </SettingsTabGroup>
  );
}
