import type { CSSProperties } from "react";

export const MUSIC_MENU_WIDTH = 208;
export const MUSIC_MENU_EDGE_PAD = 10;

/**
 * `anchor` flips above when there is no room below, so a menu hanging off a button never covers it.
 * `cursor` slides up just enough to fit, like Spotify's right-click menu, so it stays beside the pointer.
 */
export type MusicMenuPlacement = "anchor" | "cursor";

/** Where an open menu sits: under its trigger (`anchor`) or at the right-click point (`cursor`). */
export type MenuAt = { x: number; y: number; placement: MusicMenuPlacement };

export function placeMusicFloatingMenu(
  x: number,
  y: number,
  width: number,
  height: number,
  placement: MusicMenuPlacement = "anchor",
): { left: number; top: number } {
  let left = x;
  let top = y;
  if (left + width > window.innerWidth - MUSIC_MENU_EDGE_PAD) {
    left = Math.max(MUSIC_MENU_EDGE_PAD, window.innerWidth - width - MUSIC_MENU_EDGE_PAD);
  }
  if (left < MUSIC_MENU_EDGE_PAD) left = MUSIC_MENU_EDGE_PAD;
  if (top + height > window.innerHeight - MUSIC_MENU_EDGE_PAD) {
    top =
      placement === "cursor"
        ? Math.max(MUSIC_MENU_EDGE_PAD, window.innerHeight - height - MUSIC_MENU_EDGE_PAD)
        : Math.max(MUSIC_MENU_EDGE_PAD, y - height);
  }
  if (top < MUSIC_MENU_EDGE_PAD) top = MUSIC_MENU_EDGE_PAD;
  return { left, top };
}

/** Where a menu hanging off `el` should open: under it, right edges aligned for `end`. */
export function menuAnchorPoint(el: HTMLElement, align: "start" | "end" = "end"): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: align === "end" ? r.right - MUSIC_MENU_WIDTH : r.left, y: r.bottom + 6 };
}

/** The accent where `el` sits; a body portal would otherwise miss a scoped override (Settings in Music mode is red). */
export function menuAccentOf(el: Element): string | undefined {
  return getComputedStyle(el).getPropertyValue("--accent").trim() || undefined;
}

export function menuAccentStyle(accent: string | undefined): CSSProperties {
  return accent ? ({ "--rf-menu-accent": accent } as CSSProperties) : {};
}
