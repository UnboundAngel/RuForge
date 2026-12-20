import { isLinuxPlatform } from "../platformPaths";

const HINT_SEEN_KEY = "ruforge-webkit-outdated-hint-seen";

/** Names of the CSS features the app's styles rely on that this engine lacks. */
export function missingCssFeatures(): string[] {
  if (typeof CSS === "undefined" || typeof CSS.supports !== "function") return [];
  const missing: string[] = [];
  if (!CSS.supports("color", "color-mix(in srgb, red, blue)")) missing.push("color-mix()");
  if (typeof CSS.registerProperty !== "function") missing.push("@property");
  return missing;
}

/** An old WebKitGTK renders colors and animations wrong; say why once instead of leaving it a mystery. */
export async function warnIfWebkitOutdated(): Promise<void> {
  if (!isLinuxPlatform()) return;
  const missing = missingCssFeatures();
  if (missing.length === 0) return;
  console.warn(`[webkit] This WebKitGTK lacks ${missing.join(", ")}; some visuals will look wrong.`);
  try {
    if (localStorage.getItem(HINT_SEEN_KEY)) return;
    localStorage.setItem(HINT_SEEN_KEY, "1");
  } catch {
    return;
  }
  // Loaded lazily: the store reads localStorage at import, which node tests of this module lack.
  const { useRuforgeStore } = await import("../store/ruforgeStore");
  useRuforgeStore
    .getState()
    .notify("Your WebKitGTK is out of date, so some colors may look off. Update webkit2gtk-4.1.", "warning");
}
