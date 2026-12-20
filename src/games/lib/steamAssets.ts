import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { steamArt } from "./gameInfo";

/** Real asset URLs from Steam's store service, best first. */
export type SteamAssets = {
  cover: string[];
  hero: string[];
  logo: string[];
  header: string[];
  icon?: string | null;
};

export type SteamArtSet = Omit<SteamAssets, "icon">;

const resolved = new Map<number, Promise<SteamAssets | null>>();
let pending: { ids: Set<number>; flush: Promise<Record<string, SteamAssets>> } | null = null;

/** Ids asked for in the same tick go to Steam as one request. */
function queue(appId: number): Promise<Record<string, SteamAssets>> {
  if (!pending) {
    const ids = new Set<number>();
    const flush = Promise.resolve().then(() => {
      pending = null;
      return invoke<Record<string, SteamAssets>>("steam_assets_get", { appIds: [...ids] }).catch((e) => {
        console.error("steam_assets_get failed", e);
        return {};
      });
    });
    pending = { ids, flush };
  }
  pending.ids.add(appId);
  return pending.flush;
}

export function loadSteamAssets(appId: number): Promise<SteamAssets | null> {
  let p = resolved.get(appId);
  if (!p) {
    p = queue(appId).then((all) => all[String(appId)] ?? null);
    void p.then((a) => {
      if (!a) resolved.delete(appId);
    });
    resolved.set(appId, p);
  }
  return p;
}

/** Store-named paths first, then the plain links older apps still answer to. */
function mergeSteamArt(appId: number, found: SteamAssets | null): SteamArtSet {
  const plain = steamArt(appId);
  const join = (a: readonly string[] | undefined, b: readonly string[]) => [...new Set([...(a ?? []), ...b])];
  return {
    cover: join(found?.cover, plain.cover),
    hero: join(found?.hero, plain.hero),
    logo: join(found?.logo, plain.logo),
    header: join(found?.header, plain.header),
  };
}

/**
 * Library art for a Steam app. Null while the lookup runs, so a card does not flash the plain
 * link's 404 before the real one arrives; null for no app id.
 */
export function useSteamArt(appId: number | null | undefined): SteamArtSet | null {
  const [art, setArt] = useState<{ id: number; set: SteamArtSet } | null>(null);
  useEffect(() => {
    if (appId == null) return;
    let cancelled = false;
    void loadSteamAssets(appId).then((found) => {
      if (!cancelled) setArt({ id: appId, set: mergeSteamArt(appId, found) });
    });
    return () => {
      cancelled = true;
    };
  }, [appId]);
  return appId != null && art?.id === appId ? art.set : null;
}
