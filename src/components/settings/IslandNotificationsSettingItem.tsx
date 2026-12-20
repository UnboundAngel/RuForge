import { useRuforgeStore } from "@/store/ruforgeStore";
import type { IslandMode } from "@/store/types";
import { useIslandOverlaySupported } from "@/hooks/useIslandOverlaySupported";
import { SettingItem } from "./settingsChrome";
import { SettingsSegmented, type SegmentedOption } from "./SettingsSegmented";
import { SettingSwitch } from "./SettingSwitch";

const ISLAND_MODES: SegmentedOption<IslandMode>[] = [
  { value: "always", label: "Always" },
  { value: "active", label: "When active" },
  { value: "off", label: "Off" },
];

export function IslandNotificationsSettingItem() {
  const mode = useRuforgeStore((s) => s.settings.islandMode);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const supported = useIslandOverlaySupported();
  return (
    <>
      <SettingItem
        title="Dynamic Island over other apps"
        description={
          supported
            ? "When active means it only shows up for playback, downloads and new uploads."
            : "Not available here. It needs an X11 session with a compositor, and Wayland does not allow it."
        }
        keywords="dynamic island overlay always hide off other apps top of screen"
        control={
          <SettingsSegmented
            value={supported ? mode : "off"}
            options={ISLAND_MODES}
            onChange={(next) => updateSetting("islandMode", next)}
            ariaLabel="Dynamic Island over other apps"
            hidden={!supported}
          />
        }
      />
      <SettingSwitch
        setting="islandNotifications"
        title="Notifications in island"
        description="The bell opens your notifications in the island. Tapping the empty island works too."
        keywords="bell dynamic island"
      />
    </>
  );
}
