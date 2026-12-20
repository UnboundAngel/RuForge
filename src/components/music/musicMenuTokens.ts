import { cn } from "@/lib/utils";
import type { MenuTheme, MusicMenuTone } from "./musicMenuUi";

export const MUSIC_MENU_ICON_SIZE = 13;

/** Plain menu: gray icons; the accent marks only the active row. */
const NEUTRAL_TONE: MusicMenuTone = {
  icon: "var(--rf-menu-icon,#b3b3b3)",
};

export const MUSIC_MENU_TONES = {
  playback: NEUTRAL_TONE,
  transport: NEUTRAL_TONE,
  player: NEUTRAL_TONE,
  navigate: NEUTRAL_TONE,
  queue: NEUTRAL_TONE,
  playlist: NEUTRAL_TONE,
  file: NEUTRAL_TONE,
} satisfies Record<string, MusicMenuTone>;

const PANEL_BASE =
  "border rounded-[12px] shadow-2xl overflow-y-auto overflow-x-hidden rf-scrollbar p-1 flex flex-col";

/**
 * Floating menus portal to body, outside `[data-music-mode]`, so `music` redeclares its palette.
 * `library` reads the mode tokens, so a panel rendered in place (notification center) follows the mode it sits in.
 */
/** Fill and edge of a Music menu, for other floating Music chrome that should read as the same kit. */
export const MUSIC_MENU_SURFACE = "[--music-menu-fill:#0f0f0f] bg-[color:var(--music-menu-fill)] border-white/[0.1]";

const PANEL_THEME: Record<MenuTheme, string> = {
  music: `[--music-accent:#ff0033] ${MUSIC_MENU_SURFACE}`,
  library:
    "[--rf-menu-accent:var(--accent)] [--rf-menu-danger:#f87171] [--rf-menu-icon:#a3a3a3] bg-[color:var(--rf-popover-bg)] border-white/[0.06]",
};

export function panelClass(theme: MenuTheme) {
  return cn(PANEL_BASE, PANEL_THEME[theme]);
}

export const FLYOUT_ATTR = "data-music-menu-flyout";
export const PANEL_ATTR = "data-music-menu-panel";
