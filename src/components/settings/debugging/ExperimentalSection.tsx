import { SettingsSection } from "../settingsChrome";
import { SettingSwitch } from "../SettingSwitch";

export function ExperimentalSection() {
  return (
    <SettingsSection title="Experimental" keywords="experimental toggles flags behavior">
      <SettingSwitch
        setting="candidateAppIcon"
        title="Try the new app icon"
        description="Swaps the dev logo for the icon on trial everywhere it shows: taskbar, tray, title bar, My RuForge and the rest. It reads src-tauri/icons/dev/candidate.png; after replacing that file, turn this off and on. Dev builds only."
        keywords="candidate app icon logo brand trial"
      />
    </SettingsSection>
  );
}
