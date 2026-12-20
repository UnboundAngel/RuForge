import { useState } from "react";
import { MusicFloatingMenu, type MenuTheme } from "@/components/music/musicMenuUi";
import { MusicMenuFlyoutRow } from "@/components/music/musicMenuFlyout";
import type { EqPresetKey } from "@/playback/equalizer/eqPresets";
import { SettingsMenuButton, type SettingsMenuAt } from "../SettingsMenuButton";
import { EqGenreRows, EqPresetSections } from "./eqPresetRows";
import { EQ_GENRES_ICON, EQ_MENU_TONE } from "./eqPresetData";

export function EqPresetPicker({
  value,
  label,
  onPick,
  theme = "library",
}: {
  value: EqPresetKey;
  /** What the button says; Custom names the preset it came from. */
  label: string;
  onPick: (key: EqPresetKey) => void;
  theme?: MenuTheme;
}) {
  const [at, setAt] = useState<SettingsMenuAt | null>(null);
  const close = () => setAt(null);
  const pick = (key: EqPresetKey) => {
    close();
    if (key !== value) onPick(key);
  };

  return (
    <>
      <SettingsMenuButton at={at} onAt={setAt} align="start">
        {label}
      </SettingsMenuButton>
      <MusicFloatingMenu
        open={at != null}
        x={at?.x ?? 0}
        y={at?.y ?? 0}
        onClose={close}
        ariaLabel="Equalizer styles"
        placement="anchor"
        theme={theme}
        accent={at?.accent}
      >
        <EqPresetSections
          value={value}
          onPick={pick}
          genres={
            <MusicMenuFlyoutRow
              tone={EQ_MENU_TONE}
              icon={EQ_GENRES_ICON}
              label="Genres"
              ariaLabel="Genre styles"
              flyoutWidth={176}
              renderFlyout={() => <EqGenreRows value={value} onPick={pick} />}
            />
          }
        />
      </MusicFloatingMenu>
    </>
  );
}
