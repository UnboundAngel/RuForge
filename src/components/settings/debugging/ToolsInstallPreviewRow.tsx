import { Switch } from "../../ui/Switch";
import { SettingItem } from "../settingsChrome";
import { startToolsPreview, stopToolsPreview } from "@/lib/toolsInstallPreview";
import { useToolsInstallStore } from "@/store/toolsInstallStore";

/** Fakes a tools install (0 to 1 over 8 s) so the rail ring can be seen without missing tools. */
export function ToolsInstallPreviewRow() {
  const previewing = useToolsInstallStore((s) => s.previewing);

  return (
    <SettingItem
      title="Tools ring on the Download button"
      description="For 15 seconds, acts like ffmpeg and yt-dlp are downloading, then yt-dlp updating, so you can watch the progress ring on the Download button. Nothing downloads."
      keywords="tools ffmpeg yt-dlp install progress ring rail preview"
      control={
        <Switch
          checked={previewing}
          onChange={() => (previewing ? stopToolsPreview() : startToolsPreview())}
        />
      }
    />
  );
}
