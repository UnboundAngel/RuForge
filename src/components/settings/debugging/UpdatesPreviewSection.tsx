import { emit } from "@tauri-apps/api/event";
import { SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";
import { ToolsInstallPreviewRow } from "./ToolsInstallPreviewRow";

const KEYWORDS = "updater update release notes whats new changelog draft preview chip";

const NOTES_SOURCE = import.meta.env.DEV ? "the next release's draft notes" : "sample notes";

export function UpdatesPreviewSection() {
  return (
    <SettingsSection title="Updates and release preview" keywords={KEYWORDS}>
      <SettingsActionRow
        title="Cycle updater UI"
        description={`Step through Available (with the Update chip), Downloading, Installing and What's New, using ${NOTES_SOURCE}.`}
        keywords="updater phases install chip available"
        action="Cycle phases"
        onAction={() => void emit("debug-cycle-updater")}
      />
      <SettingsActionRow
        title="Preview What's New"
        description={`Open the post-update What's New dialog with ${NOTES_SOURCE}.`}
        keywords="release notes changelog draft"
        action="Preview"
        onAction={() => void emit("debug-preview-whats-new")}
      />
      <ToolsInstallPreviewRow />
    </SettingsSection>
  );
}
