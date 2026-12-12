import { useRuforgeStore } from "@/store/ruforgeStore";
import { useYtdlpUpdate } from "@/hooks/useYtdlpUpdate";
import { useDenoStatus } from "@/hooks/useDenoStatus";
import { BrandIcon } from "../../icons/BrandIcon";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsProgressAction } from "../SettingsProgressAction";
import { ToolsInstallRow } from "../ToolsInstallRow";

type YtdlpState = ReturnType<typeof useYtdlpUpdate>;
type DenoState = ReturnType<typeof useDenoStatus>;

function ytdlpDescription({ status, loading, invokeError }: YtdlpState): string {
  if (!status) {
    if (loading) return "Checking bundled YouTube downloader version…";
    return invokeError ?? "Checks GitHub for the latest yt-dlp release and installs it when newer.";
  }
  const latest = status.latestVersion?.trim();
  const active = `Active ${status.activeVersion} (${status.activeSource === "userdata" ? "user copy" : "bundled copy"}).`;
  if (status.updateAvailable && latest) return `${active} Release ${latest} is available on GitHub.`;
  if (latest && latest !== status.activeVersion) return `${active} Latest upstream release is ${latest}.`;
  if (latest) return `${active} Up to date with release ${latest}.`;
  if (status.checkError) return `${active} Could not reach GitHub: ${status.checkError}`;
  return `${active} Checks GitHub for the latest yt-dlp release.`;
}

function denoDescription({ status, loading, invokeError }: DenoState): string {
  if (!status) {
    if (loading) return "Checking JavaScript runtime…";
    if (invokeError) return invokeError;
  }
  if (!status?.present) {
    return "Not installed. Required to solve YouTube's download challenge. Install automatically below.";
  }
  return status.version ? `Installed: ${status.version}` : `Installed at ${status.path ?? "unknown path"}`;
}

export function DownloadToolsSection() {
  const onTab = useRuforgeStore((s) => s.settingsTab === "downloads");
  const notify = useRuforgeStore((s) => s.notify);
  const ytdlp = useYtdlpUpdate(onTab);
  const deno = useDenoStatus(onTab);
  const ytdlpBusy = ytdlp.loading || ytdlp.checking || ytdlp.updating;
  const denoBusy = deno.loading || deno.installing;

  const checkYtdlp = async () => {
    const result = await ytdlp.checkAndUpdate();
    if (!result.ok) notify(result.error ?? "Could not check yt-dlp version.", "error");
    else if (result.updated) notify(`yt-dlp updated to ${result.status?.activeVersion ?? "latest"}.`);
    else notify(`yt-dlp is up to date (${result.status?.activeVersion ?? "current"}).`);
  };

  const installDeno = async () => {
    const result = await deno.install();
    if (!result.ok) notify(result.error ?? "Could not install Deno.", "error");
    else notify("JavaScript runtime installed. Downloads will now solve the n-challenge automatically.");
  };

  return (
    <SettingsSection title="Updates">
      <SettingItem
        title="YouTube downloader (yt-dlp)"
        icon={<BrandIcon name="youtube" />}
        description={ytdlpDescription(ytdlp)}
        active={!ytdlpBusy}
        control={
          <SettingsProgressAction percent={ytdlp.percent} busy={ytdlpBusy} onClick={() => void checkYtdlp()}>
            {ytdlp.updating ? "Updating…" : ytdlp.checking ? "Checking…" : "Check and update"}
          </SettingsProgressAction>
        }
      />
      <SettingItem
        title="JavaScript runtime (Deno)"
        icon={<BrandIcon name="deno" />}
        description={denoDescription(deno)}
        active={!denoBusy}
        control={
          <SettingsProgressAction percent={deno.percent} busy={denoBusy} onClick={() => void installDeno()}>
            {deno.installing ? "Installing…" : deno.status?.present ? "Reinstall" : "Install"}
          </SettingsProgressAction>
        }
      />
      <ToolsInstallRow />
    </SettingsSection>
  );
}
