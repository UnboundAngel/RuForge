import { emit, listen } from "@tauri-apps/api/event";
import { Webview } from "@tauri-apps/api/webview";
import {
  cursorPosition,
  getCurrentWindow,
  LogicalPosition,
  LogicalSize,
} from "@tauri-apps/api/window";

import { debugLog } from "@/debug/debugLog";
import { NATIVE_SURFACE_LABELS, overlayWebview, setOverlaysNeeded } from "@/lib/overlayWebview";
import { radialMenuHalfExtent } from "@/lib/radialMenuAnchor";
import {
  RADIAL_NAV_FOCUSED_EVENT,
  RADIAL_NAV_OVERLAY_LABEL,
  RADIAL_NAV_OVERLAY_QUERY,
  RADIAL_NAV_READY_EVENT,
  RADIAL_NAV_STATE_EVENT,
  type RadialNavStatePayload,
} from "@/lib/radialNavOverlayEvents";
import type { NavMode } from "@/store/types";

const OVERLAY_SIDE = Math.ceil(radialMenuHalfExtent() * 2);

const activeSurfaces = new Set<string>();
let overlayReady = false;
const host = overlayWebview({
  label: RADIAL_NAV_OVERLAY_LABEL,
  query: RADIAL_NAV_OVERLAY_QUERY,
  side: OVERLAY_SIDE,
  logCategory: "radial-nav",
  setReady: (ready) => {
    overlayReady = ready;
  },
});
let overlayFocused = false;
let lastState: RadialNavStatePayload | null = null;
let visibilitySeq = 0;
let listenersInstalled = false;

export function setRadialNavSurfaceActive(label: string, active: boolean): void {
  if (active) activeSurfaces.add(label);
  else activeSurfaces.delete(label);
  setOverlaysNeeded(activeSurfaces.size > 0);
}

export function activeRadialNavSurface(): string | null {
  return NATIVE_SURFACE_LABELS.find((label) => activeSurfaces.has(label)) ?? null;
}

function installListeners(): void {
  if (listenersInstalled) return;
  listenersInstalled = true;
  void listen(RADIAL_NAV_READY_EVENT, () => {
    overlayReady = true;
    if (lastState) void emit(RADIAL_NAV_STATE_EVENT, lastState);
  });
  void listen(RADIAL_NAV_FOCUSED_EVENT, () => {
    overlayFocused = true;
  });
}

/** Create the overlay, or recreate it when a YouTube webview was created after it. */
export function ensureRadialNavOverlay(): Promise<Webview | null> {
  installListeners();
  return host.ensure();
}

let accent: string | undefined;

export function setRadialNavAccent(next: string | undefined): void {
  if (next === accent) return;
  accent = next;
  if (lastState) pushRadialNavState(lastState);
}

/** Unset until the webview shows, so pushes made earlier in the open cannot light a stale slice. */
let openPointer: { x: number; y: number } | undefined;

export function pushRadialNavState(state: RadialNavStatePayload): void {
  const full = { ...state, accent, pointer: state.open ? openPointer : undefined };
  lastState = full;
  if (overlayReady) void emit(RADIAL_NAV_STATE_EVENT, full);
}

export async function showRadialNavOverlay(
  anchor: { x: number; y: number },
  navMode: NavMode,
): Promise<boolean> {
  const seq = ++visibilitySeq;
  const webview = await ensureRadialNavOverlay();
  if (!webview || seq !== visibilitySeq) return false;
  const half = OVERLAY_SIDE / 2;
  try {
    await Promise.all([
      webview.setPosition(
        new LogicalPosition(Math.round(anchor.x - half), Math.round(anchor.y - half)),
      ),
      webview.setSize(new LogicalSize(OVERLAY_SIDE, OVERLAY_SIDE)),
    ]);
    // Read again here: the cursor keeps moving over the YouTube webview while the overlay is placed.
    const cursor = await radialNavCursorClientPoint();
    if (seq !== visibilitySeq) return false;
    openPointer = cursor ? { x: cursor.x - anchor.x, y: cursor.y - anchor.y } : undefined;
    pushRadialNavState({ open: true, navMode });
    await webview.show();
    return true;
  } catch (e) {
    debugLog("radial-nav", "warn", "overlay show failed", e);
    return false;
  }
}

export async function hideRadialNavOverlay(navMode: NavMode): Promise<void> {
  visibilitySeq += 1;
  openPointer = undefined;
  pushRadialNavState({ open: false, navMode });
  const webview = host.current();
  if (!webview) return;
  const restoreFocus = overlayFocused;
  overlayFocused = false;
  await webview.hide().catch(() => {});
  if (!restoreFocus) return;
  const surface = activeRadialNavSurface();
  if (!surface) return;
  const target = await Webview.getByLabel(surface).catch(() => null);
  await target?.setFocus().catch(() => {});
}

/** Cursor in main-window client coordinates, readable while a child webview owns the pointer. */
export async function radialNavCursorClientPoint(): Promise<{ x: number; y: number } | null> {
  try {
    const win = getCurrentWindow();
    const [cursor, inner, scale] = await Promise.all([
      cursorPosition(),
      win.innerPosition(),
      win.scaleFactor(),
    ]);
    return { x: (cursor.x - inner.x) / scale, y: (cursor.y - inner.y) / scale };
  } catch {
    return null;
  }
}
