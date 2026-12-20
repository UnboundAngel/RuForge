import { invoke } from "@tauri-apps/api/core";
import { isLinuxPlatform } from "@/platformPaths";
import { openExternalUrl } from "./openExternal";

// Redirect on ruforge.app so the invite can change without an app update.
export const DISCORD_PAGE = "https://ruforge.app/discord";

/** Opens the Discord app on the invite when it is installed (Windows), the invite page in the browser otherwise. */
export function openDiscordInvite(): Promise<void> {
  return isLinuxPlatform() ? openExternalUrl(DISCORD_PAGE) : invoke<void>("open_discord_invite");
}
