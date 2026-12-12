import { useEffect } from "react";
import { installTools, refreshToolsStatus } from "@/lib/toolsInstallFlow";
import { toolsMissing, toolsPercent, useToolsInstallStore } from "@/store/toolsInstallStore";
import { SettingItem } from "./settingsChrome";
import { SettingsProgressAction } from "./SettingsProgressAction";

/** Settings > Updates row for the ffmpeg and yt-dlp download that the installer no longer bundles. */
export function ToolsInstallRow() {
  const status = useToolsInstallStore((s) => s.status);
  const phase = useToolsInstallStore((s) => s.phase);
  const fraction = useToolsInstallStore((s) => s.fraction);
  const error = useToolsInstallStore((s) => s.error);

  useEffect(() => {
    void refreshToolsStatus();
  }, []);

  const installing = phase === "installing";
  const missing = toolsMissing(status);
  const actionLabel = installing ? "Installing…" : phase === "error" ? "Retry" : "Install";
  const label = (name: string, present: boolean | undefined) =>
    `${name} ${present ? "installed" : "missing"}`;
  const description = installing
    ? `Getting download tools ${toolsPercent(fraction)}%`
    : phase === "error" && error
      ? error.split("\n")[0]
      : status
        ? `${label("ffmpeg", status.ffmpeg && status.ffprobe)}, ${label("yt-dlp", status.ytdlp)}`
        : "Checking installed tools…";

  return (
    <SettingItem
      title="Download tools (ffmpeg, yt-dlp)"
      description={description}
      active={!installing}
      control={
        <SettingsProgressAction
          percent={installing ? toolsPercent(fraction) : null}
          busy={installing}
          onClick={() => void installTools()}
        >
          {missing || phase === "error" ? actionLabel : null}
        </SettingsProgressAction>
      }
    />
  );
}
