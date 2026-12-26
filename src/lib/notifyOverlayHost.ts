import { listen } from "@tauri-apps/api/event";
import { Webview } from "@tauri-apps/api/webview";
import { LogicalPosition, LogicalSize } from "@tauri-apps/api/window";

import { debugLog } from "@/debug/debugLog";
import {
  NOTIFY_OVERLAY_ACTION_EVENT,
  NOTIFY_OVERLAY_CLOSE_EVENT,
  NOTIFY_OVERLAY_LABEL,
  NOTIFY_OVERLAY_PANEL_WIDTH,
  NOTIFY_OVERLAY_QUERY,
  NOTIFY_OVERLAY_READY_EVENT,
  NOTIFY_OVERLAY_SHADOW_PAD,
  NOTIFY_OVERLAY_SIZE_EVENT,
  NOTIFY_OVERLAY_STATE_EVENT,
  type NotifyOverlayAction,
  type NotifyOverlayClose,
  type NotifyOverlaySize,
  type NotifyOverlayState,
} from "@/lib/notifyOverlayEvents";
import { NOTIFY_PANEL_EXIT_MS } from "@/lib/overlayMotion";
import { overlayWebview } from "@/lib/overlayWebview";
import { listenPrivateQueue, postPrivateState } from "@/lib/privateMailbox";
import { activeRadialNavSurface } from "@/lib/radialNavOverlayHost";

/** Panel placement in main-window client coordinates (CSS px equal logical px). */
export type NotifyOverlayAnchor = { top: number; right: number };

export type NotifyOverlayShowResult = "shown" | "superseded" | "unavailable";

type Handlers = { onAction: (action: NotifyOverlayAction) => void; onClose: () => void };

const OVERLAY_TARGET = { kind: "Webview", label: NOTIFY_OVERLAY_LABEL } as const;
const WIDTH = NOTIFY_OVERLAY_PANEL_WIDTH + NOTIFY_OVERLAY_SHADOW_PAD * 2;
/** Blur closes the overlay a beat before the bell's click lands; that click must not reopen it. */
const BELL_REOPEN_GUARD_MS = 250;

let overlayReady = false;
const host = overlayWebview({
  label: NOTIFY_OVERLAY_LABEL,
  query: NOTIFY_OVERLAY_QUERY,
  side: WIDTH,
  logCategory: "explorer.webview",
  setReady: (ready) => {
    overlayReady = ready;
  },
  busy: () => visible,
});
let lastState: NotifyOverlayState | null = null;
let visible = false;
let visibilitySeq = 0;
let panelHeight: number | null = null;
let listenersInstalled = false;
let handlers: Handlers | null = null;
let closedAt = 0;

export function setNotifyOverlayHandlers(next: Handlers | null): void {
  handlers = next;
}

/** True right after the overlay closed itself on blur; the bell ignores that click. */
export function notifyOverlayJustClosed(): boolean {
  return Date.now() - closedAt < BELL_REOPEN_GUARD_MS;
}

function sizeFor(height: number): LogicalSize {
  return new LogicalSize(WIDTH, Math.max(1, Math.ceil(height)) + NOTIFY_OVERLAY_SHADOW_PAD);
}

function installListeners(): void {
  if (listenersInstalled) return;
  listenersInstalled = true;
  void listen(NOTIFY_OVERLAY_READY_EVENT, () => {
    overlayReady = true;
    if (lastState) sendState(lastState);
  });
  void listen<NotifyOverlaySize>(NOTIFY_OVERLAY_SIZE_EVENT, (e) => {
    panelHeight = e.payload.height;
    if (visible) void host.current()?.setSize(sizeFor(panelHeight)).catch(() => {});
  });
  void listen<NotifyOverlayClose>(NOTIFY_OVERLAY_CLOSE_EVENT, (e) => {
    if (!visible) return;
    if (e.payload.reason === "blur") closedAt = Date.now();
    handlers?.onClose();
  });
  void listenPrivateQueue<NotifyOverlayAction>("notify-overlay-action", NOTIFY_OVERLAY_ACTION_EVENT, (action) => {
    if (visible && action && typeof action === "object") handlers?.onAction(action);
  });
}

/** Create the overlay, or recreate it when a YouTube webview was created after it. */
export function ensureNotifyOverlay(): Promise<Webview | null> {
  installListeners();
  return host.ensure();
}

function sendState(state: NotifyOverlayState): void {
  void postPrivateState("notify-overlay-state", OVERLAY_TARGET, NOTIFY_OVERLAY_STATE_EVENT, state).catch(
    () => {},
  );
}

export function pushNotifyOverlayState(state: NotifyOverlayState): void {
  lastState = state;
  if (overlayReady) sendState(state);
}

function positionFor(anchor: NotifyOverlayAnchor): LogicalPosition {
  const x = window.innerWidth - anchor.right - NOTIFY_OVERLAY_PANEL_WIDTH - NOTIFY_OVERLAY_SHADOW_PAD;
  return new LogicalPosition(Math.round(Math.max(0, x)), Math.round(anchor.top));
}

export async function showNotifyOverlay(
  anchor: NotifyOverlayAnchor,
  maxHeight: number,
): Promise<NotifyOverlayShowResult> {
  const seq = ++visibilitySeq;
  const webview = await ensureNotifyOverlay();
  if (seq !== visibilitySeq) return "superseded";
  if (!webview) return "unavailable";
  try {
    await Promise.all([
      webview.setPosition(positionFor(anchor)),
      webview.setSize(sizeFor(Math.min(panelHeight ?? maxHeight, maxHeight))),
    ]);
    if (seq !== visibilitySeq) return "superseded";
    visible = true;
    await webview.show();
    await webview.setFocus().catch(() => {});
    return "shown";
  } catch (e) {
    debugLog("explorer.webview", "warn", "notify overlay show failed", e);
    return "unavailable";
  }
}

export async function moveNotifyOverlay(anchor: NotifyOverlayAnchor): Promise<void> {
  const webview = host.current();
  if (!visible || !webview) return;
  await webview.setPosition(positionFor(anchor)).catch(() => {});
}

/** `restoreFocus` hands keyboard focus back to the YouTube page unless the user already clicked elsewhere. */
export async function hideNotifyOverlay(restoreFocus: boolean): Promise<void> {
  const seq = ++visibilitySeq;
  const wasVisible = visible;
  visible = false;
  if (lastState?.open) pushNotifyOverlayState({ ...lastState, open: false });
  const webview = host.current();
  if (!webview || !wasVisible) return;
  await new Promise((resolve) => window.setTimeout(resolve, NOTIFY_PANEL_EXIT_MS));
  if (seq !== visibilitySeq) return;
  await webview.hide().catch(() => {});
  if (!restoreFocus || notifyOverlayJustClosed()) return;
  const surface = activeRadialNavSurface();
  if (!surface) return;
  const target = await Webview.getByLabel(surface).catch(() => null);
  await target?.setFocus().catch(() => {});
}
