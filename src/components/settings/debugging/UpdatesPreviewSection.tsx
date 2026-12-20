import { emit } from "@tauri-apps/api/event";
import { SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";

const KEYWORDS = "updater update release notes whats new changelog draft preview chip cycle";

const NOTES_SOURCE = import.meta.env.DEV ? "the next release's draft notes" : "sample notes";

export function UpdatesPreviewSection() {
  return (
    <SettingsSection title="Updates" keywords={KEYWORDS}>
      <SettingsActionRow
        title="Play a fake update"
        description={`Runs every update stage in order: the Update chip, downloading, installing, then What's new with ${NOTES_SOURCE}. Nothing installs.`}
        keywords="updater phases install chip available cycle"
        action="Play"
        onAction={() => void emit("debug-cycle-updater")}
      />
      <SettingsActionRow
        title="Open What's new"
        description={`The popup people get after updating, filled with ${NOTES_SOURCE}.`}
        keywords="release notes changelog draft preview"
        action="Open"
        onAction={() => void emit("debug-preview-whats-new")}
      />
    </SettingsSection>
  );
}
