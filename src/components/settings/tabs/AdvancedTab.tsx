import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { GlanceAdblockSettingsSection } from "@games";
import { useUpdateCheckBusy } from "@/lib/updateCheckStatus";
import { isWindowsPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { readLastWhatsNew } from "@/updatePostInstall";
import { SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";
import { SettingSwitch } from "../SettingSwitch";
import { SettingsTabGroup, useSettingsTabShown } from "./SettingsTabGroup";

const UPDATE_CHECK_NOTE = "Checks GitHub for a newer RuForge build and downloads it when available.";

function UpdatesSection() {
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [whatsNewVersion] = useState(() => readLastWhatsNew()?.version ?? null);
  const checking = useUpdateCheckBusy();

  useEffect(() => {
    void getVersion().then(setAppVersion).catch(() => setAppVersion(null));
  }, []);

  return (
    <SettingsSection title="Updates">
      <SettingsActionRow
        title="Check for updates"
        description={appVersion ? `Installed v${appVersion}. ${UPDATE_CHECK_NOTE}` : UPDATE_CHECK_NOTE}
        active={!checking}
        disabled={checking}
        action={checking ? "Checking…" : "Check now"}
        onAction={() => void emit("ruforge-check-updater")}
      />
      {whatsNewVersion ? (
        <SettingsActionRow
          title="What's new"
          description={`See what changed in RuForge ${whatsNewVersion} and jump to the new features.`}
          action="View"
          onAction={() => void emit("ruforge-open-whats-new")}
        />
      ) : null}
    </SettingsSection>
  );
}

export function AdvancedTab() {
  const notify = useRuforgeStore((s) => s.notify);
  const shown = useSettingsTabShown("advanced");

  const clearCache = async () => {
    try {
      const n = await invoke<number>("clear_ruforge_cache");
      notify(`Cleared ${n} cached file(s).`);
    } catch (e) {
      console.error(e);
      notify("Failed to clear cache.");
    }
  };

  return (
    <SettingsTabGroup tab="advanced">
      {isWindowsPlatform() ? (
        // The toggle only feeds WebView2 browser args; WebKitGTK and WKWebView have no equivalent.
        <SettingsSection title="Performance">
          <SettingSwitch
            setting="hardwareAcceleration"
            title="Hardware Acceleration"
            description="Uses your GPU for smoother video. Turn off if you see glitches (restarts RuForge)."
          />
        </SettingsSection>
      ) : null}
      <GlanceAdblockSettingsSection active={shown} />
      <UpdatesSection />
      <SettingsSection title="Maintenance">
        <SettingsActionRow
          title="Clear Cache"
          description="Delete temporary files and thumbnail cache."
          active={false}
          danger
          action="Purge system cache"
          onAction={() => void clearCache()}
        />
      </SettingsSection>
    </SettingsTabGroup>
  );
}
