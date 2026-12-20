import { isLinuxPlatform } from "../platformPaths";

const WINDOWS_CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/**
 * User agent for the Explorer webviews. On Linux the override is omitted: claiming Windows Chrome
 * on WebKitGTK makes YouTube serve features the engine lacks. Spread it into the webview options.
 */
export function explorerUserAgentOption(): { userAgent?: string } {
  return isLinuxPlatform() ? {} : { userAgent: WINDOWS_CHROME_UA };
}
