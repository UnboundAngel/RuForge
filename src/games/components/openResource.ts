import { openExternalUrl } from "@/lib/openExternal";
import { isLinuxPlatform } from "@/platformPaths";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import { create } from "zustand";
import { guideHost, type GuideOpenMode, type GuideResource } from "../lib/guides";

export type GlanceTarget = {
  resource: Pick<GuideResource, "url" | "open" | "name">;
  /** The card it grows out of and shrinks back into; re-measured on close in case it moved. */
  source: HTMLElement | null;
  from: DOMRect;
};

export const useGlance = keepAcrossHmr(import.meta.hot, () => create<{ target: GlanceTarget | null }>(() => ({ target: null })), "glance");

export function closeGlance(): void {
  useGlance.setState({ target: null });
}

const OPEN_PREFS_LS_KEY = "ruforge-guide-open-prefs";

function readOpenPrefs(): Record<string, GuideOpenMode> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(OPEN_PREFS_LS_KEY) ?? "{}");
    if (!raw || typeof raw !== "object") return {};
    return Object.fromEntries(
      Object.entries(raw).filter((e): e is [string, GuideOpenMode] => e[1] === "glance" || e[1] === "browser"),
    );
  } catch {
    return {};
  }
}

/** Per-site choice of how guides open, by host. Stays on this machine; the guide's own pick is the fallback. */
export const useGuideOpenPrefs = keepAcrossHmr(import.meta.hot, () => create<Record<string, GuideOpenMode>>(readOpenPrefs), "openPrefs");

const siteOf = (url: string) => guideHost(url).toLowerCase();

export function siteOpenPref(url: string): GuideOpenMode | null {
  return useGuideOpenPrefs.getState()[siteOf(url)] ?? null;
}

/** `null` goes back to the guide's own pick. */
export function setSiteOpenPref(url: string, mode: GuideOpenMode | null): void {
  const site = siteOf(url);
  if (!site) return;
  const next = { ...useGuideOpenPrefs.getState() };
  if (mode) next[site] = mode;
  else delete next[site];
  useGuideOpenPrefs.setState(next, true);
  try {
    localStorage.setItem(OPEN_PREFS_LS_KEY, JSON.stringify(next));
  } catch {
    // storage unavailable; the choice lasts until restart
  }
}

/** Glance is a child webview Linux would pack into the main window's layout, so guides open in the browser there. */
export function glanceAvailable(): boolean {
  return !isLinuxPlatform();
}

export function useOpenMode(resource: Pick<GuideResource, "url" | "open">): GuideOpenMode {
  const mode = useGuideOpenPrefs((s) => s[siteOf(resource.url)]) ?? resource.open;
  return glanceAvailable() ? mode : "browser";
}

export function openInBrowser(url: string): void {
  if (!url.startsWith("https://")) return;
  void openExternalUrl(url).catch((e) => console.error("open guide resource failed", e));
}

/** The one place a guide resource opens. Glance needs the card it was opened from to grow out of. */
export function openResource(
  resource: GlanceTarget["resource"],
  source?: HTMLElement | null,
  mode: GuideOpenMode = siteOpenPref(resource.url) ?? resource.open,
): void {
  if (!resource.url.startsWith("https://")) return;
  if (mode === "glance" && source && glanceAvailable()) {
    useGlance.setState({ target: { resource, source, from: source.getBoundingClientRect() } });
    return;
  }
  openInBrowser(resource.url);
}
