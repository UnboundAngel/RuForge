import { FadePresence } from "@/components/motion/PageSwap";
import { Switch } from "../../ui/Switch";
import { SettingItem } from "../settingsChrome";
import { setPreviewMissing, setPreviewOn } from "@/components/system-center/toolInstallPreview";
import { useToolRowsStore, type HealthTool } from "@/components/system-center/toolRowsStore";

const TOOLS: HealthTool[] = ["yt-dlp", "FFmpeg", "FFprobe", "Deno"];

/** Swaps My RuForge > Health's tool checks for picked ones, and its Install button for a fake run of them. */
export function HealthInstallPreviewRow() {
  const on = useToolRowsStore((s) => s.previewOn);
  const missing = useToolRowsStore((s) => s.previewMissing);

  return (
    <>
      <SettingItem
        title="Tool install in My RuForge Health"
        description="My RuForge > Health shows the tools picked below as missing, and Install missing tools plays a fake install of them at real sizes over a ~50 Mbit/s line. Nothing downloads. Turn off to get the real checks back."
        keywords="tools ffmpeg ffprobe yt-dlp deno install health my ruforge progress preview fake"
        control={<Switch checked={on} onChange={setPreviewOn} />}
      />
      <FadePresence show={on}>
        <div className="rf-settings-subrows">
          {TOOLS.map((t) => (
            <SettingItem
              key={t}
              title={t}
              description=""
              keywords="tools install health preview missing"
              control={<Switch size="sm" label={t} checked={missing[t] === true} onChange={(v) => setPreviewMissing(t, v)} />}
            />
          ))}
        </div>
      </FadePresence>
    </>
  );
}
