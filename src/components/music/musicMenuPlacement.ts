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
  return { left: snapToDevicePixel(left), top: snapToDevicePixel(top) };
}

/*
 * A menu parked on a fractional pixel is composited at the subpixel during its entrance, then
 * the first hover repaints a row's text on the pixel grid: that text visibly hops once.
 */
export function snapToDevicePixel(v: number): number {
  const dpr = window.devicePixelRatio || 1;
  return Math.round(v * dpr) / dpr;
}

/**
 * Where a menu a click opens under `el` should sit: right edges aligned for `end`. Hover flyouts
 * use `placeSideFlyout` instead, which centers on the trigger.
 */
export function menuAnchorPoint(
  el: HTMLElement,
  align: "start" | "end" = "end",
  menuWidth = MUSIC_MENU_WIDTH,
): { x: number; y: number } {
  const r = el.getBoundingClientRect();
  return { x: align === "end" ? r.right - menuWidth : r.left, y: r.bottom + 6 };
}

const SIDE_FLYOUT_GAP = 4;

/**
 * A submenu opened by hovering `trigger` (a row or a notch): beside the menu that owns it, to the
 * right unless that leaves the viewport, and vertically centered on the trigger's middle, never
 * its top edge, then slid to stay on screen.
 */
export function placeSideFlyout(
  trigger: { top: number; height: number },
  owner: { left: number; right: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  let left = owner.right + SIDE_FLYOUT_GAP;
  if (left + size.width > viewport.width - MUSIC_MENU_EDGE_PAD) left = owner.left - size.width - SIDE_FLYOUT_GAP;
  left = Math.max(MUSIC_MENU_EDGE_PAD, left);
  const centered = trigger.top + trigger.height / 2 - size.height / 2;
  const top = Math.max(MUSIC_MENU_EDGE_PAD, Math.min(centered, viewport.height - size.height - MUSIC_MENU_EDGE_PAD));
  return { left, top };
}

/** The accent where `el` sits; a body portal would otherwise miss a scoped override (Settings in Music mode is red). */
export function menuAccentOf(el: Element): string | undefined {
  return getComputedStyle(el).getPropertyValue("--accent").trim() || undefined;
}

export function menuAccentStyle(accent: string | undefined): CSSProperties {
  return accent ? ({ "--rf-menu-accent": accent } as CSSProperties) : {};
}
