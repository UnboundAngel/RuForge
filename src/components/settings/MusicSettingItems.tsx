import { useRuforgeStore } from "@/store/ruforgeStore";
import { BrandIcon } from "../icons/BrandIcon";
import { Switch } from "../ui/Switch";
import { SettingItem } from "./settingsChrome";

export function MusicSettingItems() {
  const suggest = useRuforgeStore((s) => s.settings.suggestYoutubeMusicSongs !== false);
  const askMerge = useRuforgeStore((s) => !s.settings.musicMergeNoConfirm);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <>
      <SettingItem
        title="Suggest songs from YouTube Music"
        icon={<BrandIcon name="youtubemusic" />}
        description="Uses your downloaded songs to suggest new ones from YouTube Music."
        active={suggest}
        control={<Switch checked={suggest} onChange={() => updateSetting("suggestYoutubeMusicSongs", !suggest)} />}
      />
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
