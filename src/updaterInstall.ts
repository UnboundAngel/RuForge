import { isLinuxPlatform } from "./platformPaths";

/** No download bytes within this window after Install & Restart starts. */
export const UPDATER_DOWNLOAD_CONNECT_MS = 60_000;

/** No progress chunks for this long while downloading. */
export const UPDATER_DOWNLOAD_STALL_MS = 5 * 60_000;

/**
 * `downloadAndInstall` still pending past this cap after download Finished → failure.
 * A Linux .deb install waits on the pkexec password prompt, which the user may not answer right away.
 */
export const UPDATER_INSTALL_TIMEOUT_MS = isLinuxPlatform() ? 15 * 60_000 : 3 * 60_000;
