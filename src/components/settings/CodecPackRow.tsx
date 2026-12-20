import { installCodecPack } from "@/lib/codecPackFlow";
import { useToolsInstallStore, type CodecPackStatus } from "@/store/toolsInstallStore";
import { SettingItem } from "./settingsChrome";
import { SettingsProgressAction } from "./SettingsProgressAction";

const WHY = "Lets RuForge play H.264 and AAC files.";

/** Settings > Downloads > Linux row for the GStreamer libav plugin, a system package rather than a download. */
export function CodecPackRow() {
  const status = useToolsInstallStore((s) => s.status?.codecPack ?? null);
  const installing = useToolsInstallStore((s) => s.tool === "codec" && s.phase === "installing") || !!status?.installing;
  const error = useToolsInstallStore((s) => (s.tool === "codec" && s.phase === "error" ? s.error : null));

  if (!status) return null;

  return (
    <SettingItem
      title="Video codecs (GStreamer libav)"
      description={describeStatus(status, installing, error)}
      active={!installing}
      control={
        <SettingsProgressAction percent={null} busy={installing} onClick={() => void installCodecPack()}>
          {actionLabel(status, installing, error)}
        </SettingsProgressAction>
      }
    />
  );
}

function describeStatus(status: CodecPackStatus, installing: boolean, error: string | null): string {
  if (installing) return "Installing video codecs…";
  if (status.installed) return `Installed. ${WHY}`;
  if (error) return `${error} ${status.instructions ? `Run in a terminal: ${status.instructions}` : ""}`.trim();
  return `Missing. ${WHY}`;
}

function actionLabel(status: CodecPackStatus, installing: boolean, error: string | null): string | null {
  if (installing) return "Installing…";
  if (status.installed) return null;
  return error ? "Retry" : "Install";
}
