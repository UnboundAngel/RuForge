import type { ReactNode } from "react";
import { Check, Minus, SlidersVertical } from "lucide-react";
import { MusicMenuRow, MusicMenuSection } from "@/components/music/musicMenuUi";
import { eqPresetLabel, type EqPresetKey } from "@/playback/equalizer/eqPresets";
import { EQ_MENU_TONE, GENRES, ICON, SHAPES, SITUATIONS } from "./eqPresetData";

type PickProps = { value: EqPresetKey; onPick: (key: EqPresetKey) => void };

function EqPresetRow({ presetKey, icon, value, onPick }: PickProps & { presetKey: EqPresetKey; icon: ReactNode }) {
  const on = presetKey === value;
  return (
    <MusicMenuRow
      tone={EQ_MENU_TONE}
      icon={icon}
      label={eqPresetLabel(presetKey)}
      active={on}
      trailing={on ? <Check size={12} strokeWidth={2.5} className="shrink-0 text-[color:var(--rf-menu-accent,var(--music-accent))]" /> : null}
      onClick={() => onPick(presetKey)}
    />
  );
}

export function EqGenreRows({ value, onPick }: PickProps) {
  return GENRES.map((p) => (
    <EqPresetRow key={p.id} presetKey={p.id} icon={<span className="block w-3.5" />} value={value} onPick={onPick} />
  ));
}

/** Every equalizer style in one menu, grouped the same wherever it opens; `genres` is the row that leads to the genre list. */
export function EqPresetSections({ value, onPick, genres }: PickProps & { genres: ReactNode }) {
  const row = (key: EqPresetKey, icon: ReactNode) => (
    <EqPresetRow key={key} presetKey={key} icon={icon} value={value} onPick={onPick} />
  );
  return (
    <>
      <MusicMenuSection label="Flat">{row("flat", <Minus size={ICON} />)}</MusicMenuSection>
      <MusicMenuSection label="Shapes">{SHAPES.map(([id, icon]) => row(id, icon))}</MusicMenuSection>
      <MusicMenuSection label="Situations">{SITUATIONS.map(([id, icon]) => row(id, icon))}</MusicMenuSection>
      <MusicMenuSection label="Genres">{genres}</MusicMenuSection>
      <MusicMenuSection label="Custom">{row("custom", <SlidersVertical size={ICON} />)}</MusicMenuSection>
    </>
  );
}
