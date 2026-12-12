import { useState, type ReactNode } from "react";
import {
  Check,
  ChevronsDown,
  ChevronsUp,
  MicVocal,
  Minus,
  Moon,
  Music,
  SlidersVertical,
  Speaker,
  Speech,
  Volume2,
} from "lucide-react";
import {
  MUSIC_MENU_TONES,
  MusicFloatingMenu,
  MusicMenuRow,
  MusicMenuSection,
  type MenuTheme,
} from "@/components/music/musicMenuUi";
import { MusicMenuFlyoutRow } from "@/components/music/musicMenuFlyout";
import { EQ_PRESETS, eqPresetLabel, type EqPresetId, type EqPresetKey } from "@/playback/equalizer/eqPresets";
import { SettingsMenuButton, type SettingsMenuAt } from "../SettingsMenuButton";

const TONE = MUSIC_MENU_TONES.playback;
const ICON = 14;

const SHAPES: readonly [EqPresetId, ReactNode][] = [
  ["bass-booster", <ChevronsUp size={ICON} />],
  ["bass-reducer", <ChevronsDown size={ICON} />],
  ["treble-booster", <ChevronsUp size={ICON} />],
  ["treble-reducer", <ChevronsDown size={ICON} />],
  ["vocal-booster", <MicVocal size={ICON} />],
  ["loudness", <Volume2 size={ICON} />],
];

const SITUATIONS: readonly [EqPresetId, ReactNode][] = [
  ["small-speakers", <Speaker size={ICON} />],
  ["spoken-word", <Speech size={ICON} />],
  ["night-mode", <Moon size={ICON} />],
];

const NOT_GENRES = new Set<EqPresetId>(["flat", ...SHAPES.map(([id]) => id), ...SITUATIONS.map(([id]) => id)]);
const GENRES = EQ_PRESETS.filter((p) => !NOT_GENRES.has(p.id));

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
  const check = (key: EqPresetKey) =>
    key === value ? <Check size={12} strokeWidth={2.5} className="shrink-0 text-[color:var(--rf-menu-accent,var(--music-accent))]" /> : null;
  const row = (key: EqPresetKey, icon: ReactNode) => (
    <MusicMenuRow
      key={key}
      tone={TONE}
      icon={icon}
      label={eqPresetLabel(key)}
      active={key === value}
      trailing={check(key)}
      onClick={() => pick(key)}
    />
  );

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
        <MusicMenuSection label="Flat">{row("flat", <Minus size={ICON} />)}</MusicMenuSection>
        <MusicMenuSection label="Shapes">{SHAPES.map(([id, icon]) => row(id, icon))}</MusicMenuSection>
        <MusicMenuSection label="Situations">{SITUATIONS.map(([id, icon]) => row(id, icon))}</MusicMenuSection>
        <MusicMenuSection label="Genres">
          <MusicMenuFlyoutRow
            tone={TONE}
            icon={<Music size={ICON} />}
            label="Genres"
            ariaLabel="Genre styles"
            flyoutWidth={176}
            renderFlyout={() => GENRES.map((p) => row(p.id, <span className="block w-3.5" />))}
          />
        </MusicMenuSection>
        <MusicMenuSection label="Custom">{row("custom", <SlidersVertical size={ICON} />)}</MusicMenuSection>
      </MusicFloatingMenu>
    </>
  );
}
