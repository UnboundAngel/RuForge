import { disable, enable, isEnabled } from "@tauri-apps/plugin-autostart";

import type { RuforgeSettings } from "../store/types";

type SettingsStore = {
  getState(): { settings: RuforgeSettings };
  setState(partial: { settings: RuforgeSettings }): void;
};

/**
 * Dev builds never keep a startup entry: it would point at target\debug, which opens a console
 * plus a window waiting on a Vite server that is not running at login. A stale one is removed.
 */
async function dropDevEntry(): Promise<void> {
  if (await isEnabled()) await disable();
}

/** The Settings switch is an explicit choice, so turning it on also lifts a Task Manager disable. */
export async function setAutostart(want: boolean): Promise<void> {
  if (import.meta.env.DEV) return dropDevEntry();
  if (want) await enable();
  else await disable();
}

function patchSettings(store: SettingsStore, patch: Partial<RuforgeSettings>): void {
  store.setState({ settings: { ...store.getState().settings, ...patch } });
}

/**
 * Registers the default once, then only reads: a user who turns RuForge off in Task Manager or
 * Windows Settings sees the switch off instead of RuForge quietly turning itself back on.
 */
export async function mirrorAutostart(store: SettingsStore): Promise<void> {
  if (import.meta.env.DEV) return dropDevEntry();
  if (!store.getState().settings.launchAtStartupRegistered) {
    if (store.getState().settings.launchAtStartup && !(await isEnabled())) await enable();
    patchSettings(store, { launchAtStartupRegistered: true });
    return;
  }
  const enabled = await isEnabled();
  if (enabled !== store.getState().settings.launchAtStartup) {
    patchSettings(store, { launchAtStartup: enabled });
  }
}
