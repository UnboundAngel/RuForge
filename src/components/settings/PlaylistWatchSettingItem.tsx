import { SettingSwitch } from "./SettingSwitch";

export function PlaylistWatchSettingItem() {
  return (
    <SettingSwitch
      setting="playlistWatchEnabled"
      defaultOn
      title="Watch downloaded playlists"
      description="Tells you when playlists you downloaded get new videos, so you can grab them too."
    />
  );
}
