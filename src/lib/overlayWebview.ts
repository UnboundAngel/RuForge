import { invoke } from "@tauri-apps/api/core";
import { Webview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";

import { debugLog } from "@/debug/debugLog";
import { MUSIC_EXPLORE_WEBVIEW_LABEL } from "@/explorerProfileScript";
import { explorerSurfaceLabel } from "@/explorerWebviewLifecycle";
import { isLinuxPlatform } from "@/platformPaths";

/** The YouTube webviews that paint over main's DOM; overlays must stack above them. */
export const NATIVE_SURFACE_LABELS = [explorerSurfaceLabel(), MUSIC_EXPLORE_WEBVIEW_LABEL];

type OverlayWebviewOptions = {
  label: string;
  query: string;
  /** Side of the offscreen square the webview is created at before its first show. */
  side: number;
  logCategory: string;
  /** The ready flag the host tracks: true when adopting an overlay that already loaded, false on recreation. */
  setReady?: (ready: boolean) => void;
};

async function liveSurfaceLabels(): Promise<string[]> {
  const found = await Promise.all(
    NATIVE_SURFACE_LABELS.map(async (label) =>
      (await Webview.getByLabel(label).catch(() => null)) ? label : null,
    ),
  );
  return found.filter((label): label is string => label !== null);
}

async function createOverlay(opts: OverlayWebviewOptions): Promise<Webview> {
  const additionalBrowserArgs = await invoke<string | null>(
    "get_hardware_acceleration_browser_args",
  ).catch(() => null);
  return new Promise((resolve, reject) => {
    const webview = new Webview(getCurrentWindow(), opts.label, {
      url: `index.html?rfWindow=${opts.query}`,
      x: -opts.side * 2,
      y: -opts.side * 2,
      width: opts.side,
      height: opts.side,
      transparent: true,
      focus: false,
      ...(additionalBrowserArgs ? { additionalBrowserArgs } : {}),
    });
    // Only one of these fires; drop the other so each recreation does not strand a listener.
    const onCreated = webview.once("tauri://created", () => {
      void onError.then((un) => un());
      void webview.hide().catch(() => {});
      resolve(webview);
    });
    const onError = webview.once("tauri://error", (e) => {
      void onCreated.then((un) => un());
      reject(e.payload);
    });
  });
}

/** A transparent child webview of `main` kept stacked above the YouTube webviews. */
export function overlayWebview(opts: OverlayWebviewOptions) {
  let overlay: Webview | null = null;
  // Child webviews stack in creation order, so the overlay only covers surfaces that existed before it.
  let stackedAbove = new Set<string>();
  let pendingEnsure: Promise<Webview | null> | null = null;

  /** Create the overlay, or recreate it when a YouTube webview was created after it. */
  const ensure = (): Promise<Webview | null> => {
    // Linux packs in-window child webviews into main's GtkBox, shrinking the whole UI, and the
    // YouTube surfaces there are separate windows an in-window overlay could never cover anyway.
    // Callers already handle null: the bell renders in the page, tips skip the surface.
    if (isLinuxPlatform()) return Promise.resolve(null);
    if (pendingEnsure) return pendingEnsure;
    pendingEnsure = (async () => {
      try {
        const surfaces = await liveSurfaceLabels();
        const existing = overlay ?? (await Webview.getByLabel(opts.label).catch(() => null));
        if (existing) {
          if (!overlay) {
            overlay = existing;
            opts.setReady?.(true);
            stackedAbove = new Set(surfaces);
          }
          if (surfaces.every((label) => stackedAbove.has(label))) return existing;
          overlay = null;
          opts.setReady?.(false);
          await existing.close().catch(() => {});
        }
        const created = await createOverlay(opts);
        overlay = created;
        stackedAbove = new Set(surfaces);
        return created;
      } catch (e) {
        debugLog(opts.logCategory, "warn", `${opts.label} webview unavailable`, e);
        return null;
      } finally {
        pendingEnsure = null;
      }
    })();
    return pendingEnsure;
  };

  return { ensure, current: () => overlay };
}
