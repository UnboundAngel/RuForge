import { FixedHotkeyKeys } from "@/components/settings/HotkeyBindingControl";
import { SettingItem } from "@/components/settings/settingsChrome";

/** Extra fixed chords shown under Shortcuts > Games (rebinding rows come from GAMES_HOTKEY_DEFS). */
export function GamesShortcutsRows() {
  return (
    <SettingItem
      title="Close pinned glance"
      description="Closes the in-game glance while it is interactive and focused. Does nothing while it is ghosted."
      control={<FixedHotkeyKeys combos={[["Esc"]]} />}
    />
  );
}
