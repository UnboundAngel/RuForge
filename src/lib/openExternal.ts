import { invoke } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import { isLinuxPlatform } from "@/platformPaths";

/** Same scope the opener capability grants: web links only. */
function webUrl(url: string): string | null {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * Opens a web link in the default browser. On Linux it goes through Rust's own xdg-open, which
 * strips the AppImage environment the opener plugin would hand the browser. The Rust command
 * also opens local paths, so only http(s) URLs are ever sent to it.
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (!isLinuxPlatform()) {
    await openUrl(url);
    return;
  }
  const href = webUrl(url);
  if (!href) throw new Error(`Refusing to open non-web URL: ${url}`);
  await invoke("open_external_url", { url: href });
}

/** The web link a click should open in the browser: a `_blank` link, or any link with Ctrl or Shift. */
function externalLinkOf(e: MouseEvent): string | null {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.altKey) return null;
  const a = e.composedPath().find((el): el is HTMLAnchorElement => el instanceof HTMLAnchorElement);
  if (!a?.href || (a.target !== "_blank" && !e.ctrlKey && !e.shiftKey)) return null;
  return webUrl(a.href);
}

/**
 * Linux stand-in for the opener plugin's link-click script, which Rust turns off there so links
 * reach the browser through `openExternalUrl` with the host's environment.
 */
export function installExternalLinkClicks(): void {
  if (!isLinuxPlatform()) return;
  window.addEventListener("click", (e) => {
    const href = externalLinkOf(e);
    if (!href) return;
    e.preventDefault();
    void openExternalUrl(href).catch(() => undefined);
  });
}
