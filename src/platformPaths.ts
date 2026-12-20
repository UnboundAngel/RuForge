import { downloadDir, homeDir, join } from "@tauri-apps/api/path";

/** WebView user agent; good enough for default path heuristics before Tauri path APIs run. */
export function isWindowsPlatform(): boolean {
  if (typeof navigator === "undefined") return true;
  return /Windows/i.test(navigator.userAgent);
}

/** True on Linux. scripts/platform-contract.json lists what that hides or changes. */
export function isLinuxPlatform(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Linux/i.test(navigator.userAgent) && !/Android/i.test(navigator.userAgent);
}

export function isWindowsTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window && isWindowsPlatform();
}

/** Windows (SMTC) and Linux (MPRIS) have a Rust-owned media session; macOS keeps the web one. */
export function hasNativeMediaSession(): boolean {
  if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return false;
  const ua = navigator.userAgent;
  return isWindowsPlatform() || (/Linux/i.test(ua) && !/Android/i.test(ua));
}

export let DEFAULT_OUTPUT_DIR = isWindowsPlatform() ? "C:\\Downloads" : "";

export let RUFORGE_INTERNAL_DIR = isWindowsPlatform() ? "C:\\RuForge\\Media" : "";

/**
 * Resolve OS download + internal media dirs via Tauri path APIs and update module defaults.
 * Call once on main window startup.
 */
export async function hydratePlatformDefaultPaths(): Promise<{
  outputDir: string;
  internalDir: string;
}> {
  if (isWindowsPlatform()) {
    return { outputDir: DEFAULT_OUTPUT_DIR, internalDir: RUFORGE_INTERNAL_DIR };
  }
  const home = await homeDir();
  // downloadDir rejects when user-dirs.dirs names no download folder, which left both defaults empty.
  const dl = await downloadDir().catch(() => join(home, "Downloads"));
  const internal = await join(home, "RuForge", "Media");
  DEFAULT_OUTPUT_DIR = dl;
  RUFORGE_INTERNAL_DIR = internal;
  return { outputDir: dl, internalDir: internal };
}

/** What the OS calls the place deleted files go, for user-facing copy. */
export function systemTrashName(): string {
  return isWindowsPlatform() ? "Recycle Bin" : "Trash";
}
