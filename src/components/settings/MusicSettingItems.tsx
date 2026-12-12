import { useRuforgeStore } from "@/store/ruforgeStore";
import { BrandIcon } from "../icons/BrandIcon";
import { Switch } from "../ui/Switch";
import { SettingItem } from "./settingsChrome";
import { SettingSwitch } from "./SettingSwitch";

export function MusicSettingItems() {
  const askMerge = useRuforgeStore((s) => !s.settings.musicMergeNoConfirm);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <>
      <SettingSwitch
        setting="suggestYoutubeMusicSongs"
        defaultOn
        title="Suggest songs from YouTube Music"
        icon={<BrandIcon name="youtubemusic" />}
        description="Uses your downloaded songs to suggest new ones from YouTube Music."
      />
      {/* Stored inverted (musicMergeNoConfirm), so it stays off SettingSwitch. */}
      <SettingItem
        title="Ask before merging playlists"
        description=""
        keywords="drop undo"
        active={askMerge}
        control={<Switch checked={askMerge} onChange={() => updateSetting("musicMergeNoConfirm", askMerge)} />}
      />
    </>
  );
}
