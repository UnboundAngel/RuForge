import { GAMES_ENABLED } from "@games";
import { isLinuxPlatform } from "@/platformPaths";
import { FixedHotkeyKeys } from "./HotkeyBindingControl";
import { MOUSE_RIGHT_CLICK } from "./hotkeyMouseTokens";
import { SettingItem } from "./settingsChrome";

/** Fixed chords in the App group; the glance ones only exist when Games is in the build and glance runs (not Linux). */
export function AppGlanceShortcutRows() {
  const glance = GAMES_ENABLED && !isLinuxPlatform();
  return (
    <>
      <SettingItem
        title="Find on page"
        description={
          glance
            ? "Finds text on the current page, or the page open in glance. Enter and Shift+Enter step through matches."
            : "Finds text on the current page. Enter and Shift+Enter step through matches."
        }
        control={<FixedHotkeyKeys combos={[["Ctrl", "F"]]} />}
      />
      {glance ? (
        <SettingItem
          title="Back, forward and reload in glance"
          description="Moves through the pages you opened inside glance, or reloads the one that is open."
          keywords="reload glance back and forward in glance refresh"
          control={<FixedHotkeyKeys combos={[["Alt", "←"], ["Alt", "→"], ["Ctrl", "R"], ["F5"]]} />}
        />
      ) : null}
      {GAMES_ENABLED ? (
        <SettingItem
          title="Guide options"
          description={
            glance
              ? "On a guide card: open it in glance or your browser, or pick how that site always opens."
              : "On a guide card: open it in your browser or copy its link."
          }
          control={<FixedHotkeyKeys combos={[[MOUSE_RIGHT_CLICK]]} />}
        />
      ) : null}
    </>
  );
}

export function LibraryGameShortcutRows() {
  if (!GAMES_ENABLED) return null;
  return (
    <>
      <SettingItem
        title="Pick a game in Add a game"
        description="Arrows move the highlight. Enter adds that game, or the top match if none is picked."
        keywords="move through game results add the picked game"
        control={<FixedHotkeyKeys combos={[["←"], ["↑"], ["→"], ["↓"], ["Enter"]]} />}
      />
    </>
  );
}
