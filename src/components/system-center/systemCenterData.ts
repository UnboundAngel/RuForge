import { isLinuxPlatform } from "@/platformPaths";
import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { invoke } from "@tauri-apps/api/core";
import { BUILD_EDITION } from "@/lib/buildChannel";
import { SETTINGS_LS_KEY } from "@/store/settingsFileSync";

/** Mirrors Rust `system_center::pc_info::PcInfo`. */
type PcInfo = {
  os: string;
  osBuild: string | null;
  arch: string;
  cpu: string | null;
  cpuThreads: number;
  ramBytes: number | null;
  gpus: string[];
  directx: string | null;
};

/** Mirrors Rust `SystemCenterInfo`. */
export type SystemCenterInfo = {
  pc: PcInfo;
  tauri: string;
  webview: string | null;
  launches: number;
  appDataWritable: boolean;
  /** `null` when no settings file exists yet. */
  settingsFileOk: boolean | null;
};

/** Mirrors Rust `storage::AppStorage`, inside `StorageScan`. */
export type AppStorage = {
  yourData: number;
  tools: number;
  cache: number;
  probeCache: number;
  webData: number;
  logs: number;
  partial: boolean;
};

/** Everything RuForge keeps besides the downloads themselves. */
export function appStorageBytes(s: AppStorage): number {
  return s.yourData + s.tools + s.cache + s.probeCache + s.webData + s.logs;
}

export const RELEASE_CHANNEL = BUILD_EDITION ?? "Stable";
export const BUILD_TYPE = import.meta.env.DEV ? "Development" : "Release";
export const REVISION = __RF_REVISION__;

export function useAppVersion(): string | null {
  const [version, setVersion] = useState<string | null>(null);
  useEffect(() => {
    void getVersion().then(setVersion).catch(() => setVersion(null));
  }, []);
  return version;
}

/** Loads once per mount; the dialog remounts its tabs on every open, so numbers stay fresh. */
export function useInvoked<T>(command: string): T | null {
  const [value, setValue] = useState<T | null>(null);
  useEffect(() => {
    let live = true;
    invoke<T>(command)
      .then((v) => {
        if (live) setValue(v);
      })
      .catch((e) => console.warn(`[RuForge] ${command} failed`, e));
    return () => {
      live = false;
    };
  }, [command]);
  return value;
}

const GB = 1024 ** 3;

function formatRam(bytes: number | null): string | null {
  return bytes == null ? null : `${Math.round(bytes / GB)} GB`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = bytes / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v >= 10 ? Math.round(v) : v.toFixed(1)} ${units[i]}`;
}

export type DetailRow = readonly [label: string, value: string | null];

export function buildRows(version: string | null, info: SystemCenterInfo | null): DetailRow[] {
  return [
    ["Version", version ? `v${version}` : null],
    ["Channel", RELEASE_CHANNEL],
    ["Revision", REVISION],
    ["Build", BUILD_TYPE],
    ["Platform", info ? `${isLinuxPlatform() ? "Linux" : "Windows"} ${info.pc.arch}` : null],
    ["Tauri", info?.tauri ?? null],
    [isLinuxPlatform() ? "WebKitGTK" : "WebView2", info?.webview ?? null],
  ];
}

export function pcRows(info: SystemCenterInfo | null): DetailRow[] {
  const pc = info?.pc;
  return [
    ["OS", pc ? [pc.os, pc.osBuild && `build ${pc.osBuild}`].filter(Boolean).join(", ") : null],
    ["CPU", pc?.cpu ? `${pc.cpu} (${pc.cpuThreads} threads)` : null],
    ["RAM", formatRam(pc?.ramBytes ?? null)],
    ["GPU", pc && pc.gpus.length > 0 ? pc.gpus.join(", ") : null],
    ...(pc?.directx ? ([["Graphics", pc.directx]] as DetailRow[]) : []),
  ];
}

export function detailsText(build: DetailRow[], pc: DetailRow[]): string {
  const block = (title: string, rows: DetailRow[]) =>
    [title, ...rows.map(([k, v]) => `${k}: ${v ?? "Unknown"}`)].join("\n");
  return `${block("RuForge", build)}\n\n${block("Computer", pc)}\n`;
}

export function openAppFolder(which: "data" | "logs"): Promise<void> {
  return invoke<void>("system_center_open_folder", { which }).catch((e) => {
    console.warn("[RuForge] system_center_open_folder failed", e);
  });
}

/**
 * The file is the truth on boot, so it is written before the reload; localStorage gets the same
 * text so the reload cannot briefly read the old settings.
 */
export async function applySettingsAndReload(text: string): Promise<void> {
  await invoke("write_settings_file", { contents: text });
  localStorage.setItem(SETTINGS_LS_KEY, text);
  window.location.reload();
}
