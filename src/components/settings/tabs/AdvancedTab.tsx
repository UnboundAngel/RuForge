import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { emit } from "@tauri-apps/api/event";
import { GlanceAdblockSettingsSection } from "@games";
import { isStoreInstall, openStorePage } from "@/lib/storeInstall";
import { useUpdateCheckBusy } from "@/lib/updateCheckStatus";
import { isWindowsPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { whatsNewToShow } from "@/lib/releaseNotes";
import { SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";
import { SettingSwitch } from "../SettingSwitch";
import { SettingsTabGroup } from "./SettingsTabGroup";
import { useSettingsTabShown } from "./useSettingsTabShown";

const UPDATE_CHECK_NOTE = "Checks GitHub for a newer RuForge build and downloads it when available.";
const STORE_UPDATE_NOTE = "You got RuForge from the Microsoft Store, so the Store keeps it updated.";

function UpdatesSection() {
  const [appVersion, setAppVersion] = useState<string | null>(null);
  const [whatsNewVersion] = useState(() => whatsNewToShow()?.version ?? null);
  const checking = useUpdateCheckBusy();
  const [fromStore, setFromStore] = useState(false);

  useEffect(() => {
    void getVersion().then(setAppVersion).catch(() => setAppVersion(null));
    void isStoreInstall().then(setFromStore);
  }, []);

  const installed = appVersion ? `Installed v${appVersion}. ` : "";

  return (
    <SettingsSection title="Updates">
      {fromStore ? (
        <SettingsActionRow
          title="Updates"
          description={`${installed}${STORE_UPDATE_NOTE}`}
          action="Open Store"
          onAction={() => void openStorePage().catch(() => undefined)}
        />
      ) : (
        <SettingsActionRow
          title="Check for updates"
          description={`${installed}${UPDATE_CHECK_NOTE}`}
          active={!checking}
          disabled={checking}
          action={checking ? "Checking…" : "Check now"}
          onAction={() => void emit("ruforge-check-updater")}
        />
      )}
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
