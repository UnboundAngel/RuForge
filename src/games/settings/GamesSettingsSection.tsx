import { Switch } from "@/components/ui/Switch";
import {
  HotkeyBindingControl,
} from "@/components/settings/HotkeyBindingControl";
import {
  SearchableBlock,
  SettingItem,
  SettingsSection,
} from "@/components/settings/settingsChrome";
import { isLinuxPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { GamesLibrary } from "./GamesLibrary";
import { TagRulesLinks } from "./TagRulesEditor";

const DETECT_LEAD =
  "Checks which app is in front every 1.5 seconds. When a game below takes focus and the mini player is playing a video, ghost mode turns on by itself and turns off when you leave the game. Turning ghost mode off in a game saves the mini player's corner, size and opacity for that game.";
const DETECT_GLANCE =
  " The pinned in-game glance uses the same detection and also cannot show over exclusive fullscreen (use borderless or windowed).";
const DETECT_TAIL = " Nothing is checked while this is off.";

/** The overlay hooks are Win32; Linux builds only stub them. */
function InGameOverlayRows() {
  const enabled = useRuforgeStore((s) => s.settings.inGameOverlayEnabled !== false);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  return (
    <>
      <SettingItem
        title="In-game overlay"
        description="A Discord-style layer over whatever app is in front: now playing, downloads, notifications, and the focused game's guides. The shortcut under Shortcuts > Games shows and hides it. Off unregisters the shortcut and stops watching which window is in front. Does nothing over exclusive fullscreen."
        active={enabled}
        control={
          <Switch
            checked={enabled}
            onChange={(on) => updateSetting("inGameOverlayEnabled", on)}
            label="In-game overlay"
          />
        }
      />
      <SettingItem
        title="In-game overlay shortcut"
        description="Shows or hides the overlay while another app is in front. Unregistered while RuForge's main window has focus so it does not steal the keys inside the app."
        control={<HotkeyBindingControl id="overlay.toggle" />}
      />
    </>
  );
}

export function GamesSettingsSection() {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const linux = isLinuxPlatform();

  return (
    <SettingsSection
      title="Games"
      keywords="game detection installed steam epic gog minecraft auto ghost layout corner fullscreen borderless chapter pause guide overlay"
    >
      <SettingItem
        title="Detect games"
        description={`${DETECT_LEAD}${linux ? "" : DETECT_GLANCE}${DETECT_TAIL}`}
        active={settings.gameDetectionEnabled}
        control={
          <Switch
            checked={settings.gameDetectionEnabled}
            onChange={(on) => updateSetting("gameDetectionEnabled", on)}
            label="Detect games"
          />
        }
      />
      <SettingItem
        title="Add installed games automatically"
        description={
          linux
            ? "Once per launch, Steam games you play through Proton are added to the list below with their install folder. A game you remove stays removed. Needs Detect games on."
            : "Once per launch, games installed through Steam, Epic Games or GOG are added to the list below with their install folder. A game you remove stays removed. Needs Detect games on."
        }
        active={settings.gameDetectionEnabled && settings.autoAddInstalledGames}
        control={
          <Switch
            checked={settings.autoAddInstalledGames}
            onChange={(on) => updateSetting("autoAddInstalledGames", on)}
            label="Add installed games automatically"
          />
        }
      />
      {linux ? null : <InGameOverlayRows />}
      <SettingItem
        title="Pause at the end of each chapter"
        description="Only in ghost mode. When a chapter of the video finishes, playback pauses at the start of the next one and the chapter line shows which one is up. Press the ghost mode play/pause shortcut to keep going. Looping the video skips these pauses."
        active={settings.ghostPauseAtChapterEnd}
        control={
          <Switch
            checked={settings.ghostPauseAtChapterEnd}
            onChange={(on) => updateSetting("ghostPauseAtChapterEnd", on)}
            label="Pause at the end of each chapter"
          />
        }
      />
      <SearchableBlock keywords="game games minecraft add steam auto ghost layout library">
        <GamesLibrary />
      </SearchableBlock>
      <SearchableBlock keywords="tag tags rules label auto tag title channel description game library videos">
        <TagRulesLinks />
      </SearchableBlock>
    </SettingsSection>
  );
}
