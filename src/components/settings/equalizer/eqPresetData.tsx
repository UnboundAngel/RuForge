import type { ReactNode } from "react";
import {
  ChevronsDown,
  ChevronsUp,
  MicVocal,
  Moon,
  Music,
  Speaker,
  Speech,
  Volume2,
} from "@/components/icons/blade/icons";
import { MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { EQ_PRESETS, eqPresetLabel, type EqPresetId, type EqPresetKey } from "@/playback/equalizer/eqPresets";

export const EQ_MENU_TONE = MUSIC_MENU_TONES.playback;
export const ICON = 14;

export const EQ_GENRES_ICON = <Music size={ICON} />;

export const SHAPES: readonly [EqPresetId, ReactNode][] = [
  ["bass-booster", <ChevronsUp size={ICON} />],
  ["bass-reducer", <ChevronsDown size={ICON} />],
  ["treble-booster", <ChevronsUp size={ICON} />],
  ["treble-reducer", <ChevronsDown size={ICON} />],
  ["vocal-booster", <MicVocal size={ICON} />],
  ["loudness", <Volume2 size={ICON} />],
];

export const SITUATIONS: readonly [EqPresetId, ReactNode][] = [
  ["small-speakers", <Speaker size={ICON} />],
  ["spoken-word", <Speech size={ICON} />],
  ["night-mode", <Moon size={ICON} />],
];

const NOT_GENRES = new Set<EqPresetId>(["flat", ...SHAPES.map(([id]) => id), ...SITUATIONS.map(([id]) => id)]);
export const GENRES = EQ_PRESETS.filter((p) => !NOT_GENRES.has(p.id));

/** The genre `key` names, or "" when it is not a genre, for the value beside a Genres row. */
export function eqGenreLabel(key: EqPresetKey): string {
  return GENRES.some((p) => p.id === key) ? eqPresetLabel(key) : "";
}
