import { EqualizerSettingItem } from "./equalizer/EqualizerSettingItem";
import { VolumeLevelingSettingItem } from "./VolumeLevelingSettingItem";

/** The rows that change how audio sounds, kept out of SettingsView to hold it at its size cap. */
export function PlaybackSoundRows() {
  return (
    <>
      <VolumeLevelingSettingItem />
      <EqualizerSettingItem />
    </>
  );
}
