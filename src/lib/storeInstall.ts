import { invoke } from "@tauri-apps/api/core";

/** Opens RuForge's Store page in the Store app (web page as fallback). */
export function openStorePage(): Promise<void> {
  return invoke<void>("open_store_page");
}

let cached: Promise<boolean> | null = null;

/** True when RuForge runs from its Microsoft Store package, which the Store keeps updated. */
export function isStoreInstall(): Promise<boolean> {
  cached ??= invoke<boolean>("is_store_install").catch(() => false);
  return cached;
}
