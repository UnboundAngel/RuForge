import { SlidersHorizontal } from "lucide-react";
import { Switch } from "@/components/ui/Switch";
import { FadePresence } from "@/components/motion/PageSwap";
import { MusicMenuRow, MusicMenuSection, MusicMenuSubmenuRow } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE } from "@/components/music/musicMenuTokens";
import { EQ_PROFILE_SCOPE, type EqProfileId } from "@/playback/equalizer/eqProfiles";
import { openEqualizerSettings } from "@/components/settings/equalizer/openEqualizerSettings";
import { EqStrengthSlider } from "@/components/settings/equalizer/EqStrengthSlider";
import { EqGenreRows, EqPresetSections } from "@/components/settings/equalizer/eqPresetRows";
import { EQ_GENRES_ICON, EQ_MENU_TONE, eqGenreLabel } from "@/components/settings/equalizer/eqPresetData";
import { useEqualizerControls } from "@/components/settings/equalizer/useEqualizerControls";
import { PlayerMenuPageHeader } from "./PlayerMenuPageHeader";

// The player owns element fullscreen, so Settings would open hidden behind it.
function revealEqualizerSettings(): void {
  if (document.fullscreenElement) void document.exitFullscreen();
  openEqualizerSettings();
}

/** Style and strength for the equalizer of what is playing; the curve and Compare stay in Settings. */
export function PlayerEqPage({
  profile,
  onBack,
  onGenres,
  onClose,
}: {
  profile: EqProfileId;
  onBack: () => void;
  onGenres: () => void;
  onClose: () => void;
}) {
  const c = useEqualizerControls(profile);
  return (
    <>
      <PlayerMenuPageHeader
        title="Equalizer"
        onBack={onBack}
        end={<Switch size="sm" checked={c.eq.enabled} onChange={c.setEnabled} label="Equalizer" />}
      />
      <p className="px-2 pb-2 text-[11.5px] leading-snug text-white/45">{EQ_PROFILE_SCOPE[profile]}</p>
      {/* A custom curve has no strength, so the slider leaves instead of holding an empty gap. */}
      <FadePresence show={c.scalable} className="px-2 pb-3">
        <EqStrengthSlider value={c.eq.level} onChange={c.setLevel} thumbFill="var(--rf-popover-bg)" />
      </FadePresence>
      <EqPresetSections
        value={c.eq.preset}
        onPick={c.pick}
        genres={
          <MusicMenuSubmenuRow
            tone={EQ_MENU_TONE}
            icon={EQ_GENRES_ICON}
            label="Genres"
            value={eqGenreLabel(c.eq.preset)}
            onClick={onGenres}
          />
        }
      />
      <MusicMenuSection label="Settings">
        <MusicMenuRow
          tone={EQ_MENU_TONE}
          icon={<SlidersHorizontal size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} />}
          label="More in Settings"
          onClick={() => {
            onClose();
            revealEqualizerSettings();
          }}
        />
      </MusicMenuSection>
    </>
  );
}

export function PlayerEqGenresPage({ profile, onBack }: { profile: EqProfileId; onBack: () => void }) {
  const c = useEqualizerControls(profile);
  return (
    <>
      <PlayerMenuPageHeader title="Genres" onBack={onBack} />
      <MusicMenuSection label="Genres">
        <EqGenreRows value={c.eq.preset} onPick={c.pick} />
      </MusicMenuSection>
    </>
  );
}
