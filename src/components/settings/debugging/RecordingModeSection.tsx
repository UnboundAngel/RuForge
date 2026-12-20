import { setRecordingMode, useRecordingMode } from "@/lib/recordingMode";
import { Switch } from "../../ui/Switch";
import { SettingItem, SettingsSection } from "../settingsChrome";

export function RecordingModeSection() {
  const on = useRecordingMode();
  return (
    <SettingsSection title="Screen recording" keywords="recording demo clip capture cursor smooth scroll">
      <SettingItem
        title="Recording mode"
        description="Swaps your cursor for a gliding one and smooths wheel scrolling, so demo clips look clean. Resets on restart."
        keywords="demo video cursor smooth scroll screen record"
        active={on}
        control={<Switch checked={on} onChange={setRecordingMode} />}
      />
    </SettingsSection>
  );
}
