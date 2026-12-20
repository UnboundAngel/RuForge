import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { isLinuxPlatform } from "@/platformPaths";

/**
 * Linux only: WebKitGTK cannot play media from the `asset` scheme, so media elements read local
 * files from a loopback server the app starts (`src-tauri/src/media_server`). Everywhere else this
 * stays `convertFileSrc`, and images always do.
 */
let loopbackBase: string | null = null;

const LOOPBACK_PATH = /^\/[0-9a-f]{48}\/(.*)$/;

/** Call once before first render; a failure leaves media on the asset scheme. */
export async function initMediaSrc(): Promise<void> {
  if (!isLinuxPlatform()) return;
  try {
    const info = await invoke<{ port: number; token: string } | null>("media_server_info");
    if (info) loopbackBase = `http://127.0.0.1:${info.port}/${info.token}/`;
  } catch {
    loopbackBase = null;
  }
}

/** The URL for an `<audio>` or `<video>` playing a local file. */
export function mediaSrc(path: string): string {
  return loopbackBase ? loopbackBase + encodeURIComponent(path) : convertFileSrc(path);
}

/** The file path behind a local media URL, or null for anything else (a stream). */
export function localPathFromMediaUrl(url: URL): string | null {
  // Windows serves assets from asset.localhost, Linux and macOS from asset://localhost.
  const isAssetHost = url.hostname === "asset.localhost" || (url.protocol === "asset:" && url.hostname === "localhost");
  if (isAssetHost) return decodeURIComponent(url.pathname.slice(1));
  if (url.hostname === "127.0.0.1") {
    const match = LOOPBACK_PATH.exec(url.pathname);
    if (match) return decodeURIComponent(match[1]!);
  }
  return null;
}
