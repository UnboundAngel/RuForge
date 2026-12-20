import { SettingsSection } from "../settingsChrome";
import { HealthInstallPreviewRow } from "./HealthInstallPreviewRow";
import { ToolsInstallPreviewRow } from "./ToolsInstallPreviewRow";

export function DownloadToolsPreviewSection() {
  return (
    <SettingsSection title="Download tools" keywords="tools yt-dlp ffmpeg ffprobe deno install preview fake">
      <ToolsInstallPreviewRow />
      <HealthInstallPreviewRow />
    </SettingsSection>
  );
}
