import { invoke } from "@tauri-apps/api/core";
import * as runKey from "@tauri-apps/plugin-autostart";

import { isLinuxPlatform } from "../platformPaths";
import type { RuforgeSettings } from "../store/types";
import { isStoreInstall } from "./storeInstall";

/** A Store install's Run key lands inside the package where Windows never reads it; its manifest StartupTask is the real switch. */
async function startupTask(want?: boolean): Promise<boolean> {
  return invoke<boolean>("store_autostart", { want: want ?? null });
}

async function isEnabled(): Promise<boolean> {
  return (await isStoreInstall()) ? startupTask() : runKey.isEnabled();
}

async function enable(): Promise<void> {
  if (await isStoreInstall()) await startupTask(true);
  else await runKey.enable();
}

async function disable(): Promise<void> {
  if (await isStoreInstall()) await startupTask(false);
  else await runKey.disable();
}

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
  // The Linux entry stores the AppImage's path ($APPIMAGE), which goes stale when the user moves the file.
  if (enabled && isLinuxPlatform()) await enable();
  if (enabled !== store.getState().settings.launchAtStartup) {
    patchSettings(store, { launchAtStartup: enabled });
  }
}
