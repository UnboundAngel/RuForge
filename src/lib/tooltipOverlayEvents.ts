import type { TooltipContent } from "@/components/ui/TooltipBubble";

/** Child webview in `main` that paints house tooltips above the YouTube webviews. */
export const TOOLTIP_OVERLAY_LABEL = "tooltip-overlay";
/** `?rfWindow=` value; inside a child webview `getCurrentWindow().label` is still `main`. */
export const TOOLTIP_OVERLAY_QUERY = "tooltip-overlay";
export const TOOLTIP_OVERLAY_STATE_EVENT = "tooltip-overlay-state";

/** Transparent gutter so the tip's float shadow and caret are not clipped at the webview edge. */
export const TOOLTIP_OVERLAY_PAD = 24;

/** `key` changes per anchor so the overlay replays the entrance; `width` pins wrapping to main's layout. */
export type TooltipOverlayState =
  | (TooltipContent & { key: number; width: number })
  | null;

export function isTooltipOverlayDocument(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("rfWindow") === TOOLTIP_OVERLAY_QUERY;
  } catch {
    return false;
  }
}
