import { invoke } from "@tauri-apps/api/core";
import { Webview } from "@tauri-apps/api/webview";
import type { Window } from "@tauri-apps/api/window";

import { isLinuxPlatform } from "@/platformPaths";

/**
 * Linux YouTube surfaces are child windows Rust keeps over main's content rect
 * (`explorer_embed.rs`): an in-window child webview is packed into main's GtkBox and shrinks the
 * whole UI. Never create or move them through the JS `Webview` API there.
 */
type LinuxExplorerSurface = "explorer" | "music";

/** Places (and on first call creates) the Linux surface; true when it was just created. */
export function placeLinuxExplorerSurface(
  surface: LinuxExplorerSurface,
  bounds: { x: number; y: number; width: number; height: number },
  url?: string,
): Promise<boolean> {
  return invoke<boolean>("ensure_embedded_explorer_bounds", { ...bounds, surface, url });
}

export function hideLinuxExplorerSurface(surface: LinuxExplorerSurface): Promise<void> {
  return invoke("set_embedded_explorer_visible", { visible: false, surface });
}

/** In-window child webview label (`App.tsx`). */
const EMBEDDED_EXPLORER_WEBVIEW_LABEL = "explorer-view";
/** Must match `LINUX_EXPLORER_LABEL` in `explorer_embed.rs`. */
const LINUX_EXPLORER_SURFACE_LABEL = "explorer-surface";

/** Label of the Explorer's YouTube webview on this platform. */
export function explorerSurfaceLabel(): string {
  return isLinuxPlatform() ? LINUX_EXPLORER_SURFACE_LABEL : EMBEDDED_EXPLORER_WEBVIEW_LABEL;
}

/** Pause HTML5 / YouTube player media when leaving the Explorer tab. */
export const EXPLORER_PAUSE_MEDIA_SCRIPT = `(function(){try{document.querySelectorAll("video,audio").forEach(function(m){try{m.pause();}catch(e){}});var p=document.getElementById("movie_player");if(p&&typeof p.pauseVideo==="function")p.pauseVideo();}catch(e){}})();`;

/** Non-https targets (javascript:, file:) can arrive from a page via `explorer-url`; reload in place instead. */
export function explorerNavigateOrReloadScript(url: string): string {
  if (!/^https:\/\//i.test(url.trim())) return MUSIC_EXPLORE_RELOAD_IN_PLACE_SCRIPT;
  const encoded = JSON.stringify(url);
  return `(function(){try{var t=${encoded};if(location.href!==t)location.href=t;else location.reload();}catch(e){}})();`;
}

/** Reload the current YTM page using live webview location.href (not host-side URL cache). */
export const MUSIC_EXPLORE_RELOAD_IN_PLACE_SCRIPT =
  `(function(){try{var t=location.href;if(!t)return;if(location.href!==t)location.href=t;else location.reload();}catch(e){}})();`;

/** Always navigate (used when switching YTM search from Home). */
export function explorerForceNavigateScript(url: string): string {
  const encoded = JSON.stringify(url);
  return `(function(){try{var t=${encoded};if(location.href===t)return;location.assign(t);}catch(e){try{location.href=${encoded};}catch(e2){}}})();`;
}

function explorerAlreadyExistsError(payload: unknown): boolean {
  if (typeof payload === "string") {
    return payload.includes("already exists");
  }
  return false;
}

export async function getEmbeddedExplorerWebview(
  label: string = explorerSurfaceLabel(),
): Promise<Webview | null> {
  try {
    return await Webview.getByLabel(label);
  } catch {
    return null;
  }
}

export type EnsureEmbeddedExplorerWebviewOptions = {
  window: Window;
  label: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  dataDirectory: string;
  userAgent?: string;
  additionalBrowserArgs?: string | null;
};

/** Attach to an existing child webview or create one. Survives Vite HMR / hard refresh. */
export function ensureEmbeddedExplorerWebview(
  opts: EnsureEmbeddedExplorerWebviewOptions,
): Promise<Webview> {
  return new Promise((resolve, reject) => {
    void (async () => {
      const existing = await getEmbeddedExplorerWebview(opts.label);
      if (existing) {
        resolve(existing);
        return;
      }

      const webview = new Webview(opts.window, opts.label, {
        url: opts.url,
        x: opts.x,
        y: opts.y,
        width: opts.width,
        height: opts.height,
        dataDirectory: opts.dataDirectory,
        userAgent: opts.userAgent,
        ...(opts.additionalBrowserArgs
          ? { additionalBrowserArgs: opts.additionalBrowserArgs }
          : {}),
      });

      // Only one of these fires; drop the other so each recreation does not strand a listener.
      const onCreated = webview.once("tauri://created", () => {
        void onError.then((un) => un());
        resolve(webview);
      });

      const onError = webview.once("tauri://error", (e) => {
        void onCreated.then((un) => un());
        void (async () => {
          if (explorerAlreadyExistsError(e.payload)) {
            const recovered = await getEmbeddedExplorerWebview(opts.label);
            if (recovered) {
              resolve(recovered);
              return;
            }
          }
          reject(e);
        })();
      });
    })();
  });
}
