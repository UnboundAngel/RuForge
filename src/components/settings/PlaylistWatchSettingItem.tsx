import { useRuforgeStore } from "@/store/ruforgeStore";
import { Switch } from "../ui/Switch";
import { SettingItem } from "./settingsChrome";

export function PlaylistWatchSettingItem() {
  const on = useRuforgeStore((s) => s.settings.playlistWatchEnabled !== false);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <SettingItem
      title="Watch downloaded playlists"
      description="Tells you when playlists you downloaded get new videos, so you can grab them too."
      active={on}
      control={<Switch checked={on} onChange={() => updateSetting("playlistWatchEnabled", !on)} />}
    />
  );
}
