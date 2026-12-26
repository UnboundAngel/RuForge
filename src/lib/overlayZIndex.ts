/**
 * Shared overlay stacking tiers. Prefer these class strings over raw z-[N]
 * when touching a surface so confirm can sit above every fullscreen that
 * triggers it without racing JSX tree order.
 */
export const OVERLAY_Z_CLASS = {
  /** First-run welcome: over the app shell, under every dialog, so the codec steps sheet and confirms show above it. */
  welcome: "z-[280]",
  settings: "z-[300]",
  downloader: "z-[300]",
  /** Bug screenshots viewer and other in-shell fullscreens: over Settings, under the toast host (z-350, same shell) so their toasts stay visible and clickable. */
  captureViewer: "z-[340]",
  fullscreen: "z-[400]",
  confirm: "z-[450]",
  updater: "z-[600]",
  /** Title bar window controls: above every dialog tier so close / minimize / maximize never get covered. */
  windowChrome: "z-[700]",
  menus: "z-[9999]",
  crash: "z-[100000]",
} as const;

export type OverlayZTier = keyof typeof OVERLAY_Z_CLASS;

/** Portaled drag previews must sit above the settings / downloader tier they are dragged inside. */
export const DRAG_OVERLAY_Z = 350;
