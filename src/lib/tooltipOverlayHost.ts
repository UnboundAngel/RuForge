import { LogicalPosition, LogicalSize } from "@tauri-apps/api/window";

import { debugLog } from "@/debug/debugLog";
import { NATIVE_SURFACE_LABELS, overlayWebview } from "@/lib/overlayWebview";
import { postPrivateState } from "@/lib/privateMailbox";
import { activeRadialNavSurface, ensureRadialNavOverlay } from "@/lib/radialNavOverlayHost";
import {
  TOOLTIP_OVERLAY_LABEL,
  TOOLTIP_OVERLAY_PAD,
  TOOLTIP_OVERLAY_QUERY,
  TOOLTIP_OVERLAY_STATE_EVENT,
  type TooltipOverlayState,
} from "@/lib/tooltipOverlayEvents";

/** Attribute on the DOM box each YouTube webview is laid over; its value is the webview label. */
const NATIVE_SURFACE_ATTR = "data-native-surface";

/** Spread on the box a YouTube webview is laid over, so tips that land on it go to the overlay. */
export const nativeSurfaceProps = (label: string) => ({ [NATIVE_SURFACE_ATTR]: label });

const OVERLAY_TARGET = { kind: "Webview", label: TOOLTIP_OVERLAY_LABEL } as const;
const host = overlayWebview({
  label: TOOLTIP_OVERLAY_LABEL,
  query: TOOLTIP_OVERLAY_QUERY,
  side: 64,
  logCategory: "explorer.webview",
  busy: () => visible,
});

let visible = false;
let visibilitySeq = 0;

type Box = { left: number; top: number; width: number; height: number };

/** True when `box` (main-window client px) overlaps the YouTube webview that is up right now. */
export function boxUnderNativeSurface(box: Box): boolean {
  const label = activeRadialNavSurface();
  if (!label || !NATIVE_SURFACE_LABELS.includes(label)) return false;
  const el = document.querySelector(`[${NATIVE_SURFACE_ATTR}="${label}"]`);
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return (
    box.left < r.right
    && box.left + box.width > r.left
    && box.top < r.bottom
    && box.top + box.height > r.top
  );
}

/** Overlays that must sit above a YouTube webview once it exists: the radial nav and tooltips. */
export function ensureNativeSurfaceOverlays(): void {
  void ensureRadialNavOverlay();
  void host.ensure();
}

function sendState(state: TooltipOverlayState): void {
  void postPrivateState("tooltip-overlay-state", OVERLAY_TARGET, TOOLTIP_OVERLAY_STATE_EVENT, state).catch(
    () => {},
  );
}

/** Paint the tip in the overlay webview at `box`, which is where main would have drawn it. */
export async function showTooltipOverlay(state: NonNullable<TooltipOverlayState>, box: Box): Promise<void> {
  const seq = ++visibilitySeq;
  const webview = await host.ensure();
  if (!webview || seq !== visibilitySeq) return;
  sendState(state);
  try {
    await Promise.all([
      webview.setPosition(
        new LogicalPosition(Math.round(box.left - TOOLTIP_OVERLAY_PAD), Math.round(box.top - TOOLTIP_OVERLAY_PAD)),
      ),
      webview.setSize(
        new LogicalSize(Math.ceil(box.width) + TOOLTIP_OVERLAY_PAD * 2, Math.ceil(box.height) + TOOLTIP_OVERLAY_PAD * 2),
      ),
    ]);
    if (seq !== visibilitySeq) return;
    visible = true;
    await webview.show();
    // A hide that landed while show was in flight saw nothing to hide yet.
    if (seq !== visibilitySeq && !visible) await webview.hide();
  } catch (e) {
    debugLog("explorer.webview", "warn", "tooltip overlay show failed", e);
  }
}

export function hideTooltipOverlay(): void {
  visibilitySeq += 1;
  if (!visible) return;
  visible = false;
  // Clear first so the next show never flashes the previous label at the new spot.
  sendState(null);
  void host.current()?.hide().catch(() => {});
}
