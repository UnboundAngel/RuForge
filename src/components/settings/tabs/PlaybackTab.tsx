import { GAMES_ENABLED, GamesSettingsSection } from "@games";
import { useWaylandSession, withWaylandNote } from "@/hooks/useWaylandSession";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { MINI_GHOST_OPACITY_MIN, clampMiniGhostOpacity } from "@/store/types";
import { Slider } from "../../ui/Slider";
import { HotkeyBindingControl } from "../HotkeyBindingControl";
import { PlaybackSoundRows } from "../PlaybackSoundRows";
import { SearchableBlock, SettingItem, SettingsSection } from "../settingsChrome";
import { SettingSwitch } from "../SettingSwitch";
import { SponsorBlockSettingsTree } from "../SponsorBlockSettingsTree";
import { SettingsTabGroup } from "./SettingsTabGroup";

const GHOST_RANGE = 1 - MINI_GHOST_OPACITY_MIN;
const SPONSORBLOCK_KEYWORDS = "sponsor skip segment youtube chapters";

const GHOST_DESCRIPTION = `Ghost mode keeps the mini player on top of ${GAMES_ENABLED ? "a game or " : ""}any other app and lets every click pass through to it. This sets how see-through the player gets.${GAMES_ENABLED ? " A game with a saved layout under Games uses its own opacity instead; reset that layout to go back to this one." : ""} It shows over borderless and windowed games, not over exclusive fullscreen.`;

function GhostOpacityControl() {
  const opacity = useRuforgeStore((s) => clampMiniGhostOpacity(s.settings.miniGhostOpacity));
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const percent = `${Math.round(opacity * 100)}%`;
  return (
    <div className="flex w-52 items-center gap-3">
      <Slider
        level={(opacity - MINI_GHOST_OPACITY_MIN) / GHOST_RANGE}
        onChange={(level) =>
          updateSetting("miniGhostOpacity", Math.round((MINI_GHOST_OPACITY_MIN + level * GHOST_RANGE) * 100) / 100)
        }
        label="Default ghost opacity"
        valueText={percent}
        step={0.05 / GHOST_RANGE}
        thumbFill="var(--rf-set-well)"
        className="flex-1"
      />
      <span className="w-9 text-right text-[11px] font-black tabular-nums text-stone-300">{percent}</span>
    </div>
  );
}

export function PlaybackTab() {
  const wayland = useWaylandSession();
  return (
    <SettingsTabGroup tab="playback">
      <SettingsSection title="Playback">
        <SettingSwitch
          setting="audioAutoAdvanceFolder"
          defaultOn
          title="Auto-advance local audio"
          description="When a song ends, plays the next one in the same folder."
        />
        <SettingSwitch
          setting="audioPrefetchNext"
          defaultOn
          title="Prefetch next audio"
          description="Loads the next song early so there's less silence between tracks."
        />
        <PlaybackSoundRows />
      </SettingsSection>
      <SettingsSection
        title="Ghost mode"
        keywords="ghost click-through overlay game mini player opacity transparent"
      >
        <SettingItem title="Default ghost opacity" description={GHOST_DESCRIPTION} control={<GhostOpacityControl />} />
        <SettingItem
          title="Ghost mode shortcut"
          description={withWaylandNote(
            "Turns ghost mode on or off from any app. Its playback keys work everywhere while it's on.",
            wayland,
          )}
          control={<HotkeyBindingControl id="player.ghostMode" />}
        />
      </SettingsSection>
      <GamesSettingsSection />
      <SettingsSection title="SponsorBlock" keywords={SPONSORBLOCK_KEYWORDS}>
        <SearchableBlock flat keywords={SPONSORBLOCK_KEYWORDS}>
          <SponsorBlockSettingsTree />
        </SearchableBlock>
      </SettingsSection>
    </SettingsTabGroup>
  );
}
