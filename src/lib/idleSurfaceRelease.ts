import { invoke } from "@tauri-apps/api/core";

import { isLinuxPlatform } from "@/platformPaths";

const SURFACE_IDLE_MS = 5 * 60_000;
const timers = new Map<string, number>();
const releasedUrls = new Map<string, string>();

export function keepSurface(label: string): void {
  window.clearTimeout(timers.get(label));
  timers.delete(label);
}

/** Close a YouTube webview the user left and that stays silent; `takeReleasedUrl` says where it was. */
export function releaseSurfaceWhenIdle(label: string, onReleased?: () => void): void {
  if (isLinuxPlatform()) return;
  keepSurface(label);
  const timer = window.setTimeout(() => {
    void invoke<string | null>("webview_release_if_silent", { label })
      .then((url) => {
        if (url) {
          releasedUrls.set(label, url);
          onReleased?.();
        } else if (timers.get(label) === timer) {
          releaseSurfaceWhenIdle(label, onReleased);
        }
      })
      .catch(() => {});
  }, SURFACE_IDLE_MS);
  timers.set(label, timer);
}

export function wasSurfaceReleased(label: string): boolean {
  return releasedUrls.has(label);
}

export function takeReleasedUrl(label: string): string | null {
  const url = releasedUrls.get(label) ?? null;
  releasedUrls.delete(label);
  return url;
}
