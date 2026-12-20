import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BUILTIN_GAME_DETAILS, storeRefFor, useBuiltinArt, useGameDetails, type StoreRef } from "./gameInfo";
import { squashName } from "./games";
import { useSteamArt } from "./steamAssets";

type SearchHit = { steamAppId: number | null; xboxProductId: string | null; name: string };

const nameMatches = new Map<string, Promise<StoreRef>>();

/** A store listing with exactly this name, so games from Epic or GOG still find their art. */
function matchByName(name: string): Promise<StoreRef> {
  const key = squashName(name);
  let p = nameMatches.get(key);
  if (!p) {
    p = invoke<SearchHit[]>("game_search", { query: name })
      .then((hits) => {
        const hit = hits.find((h) => squashName(h.name) === key);
        if (hit?.steamAppId != null) return { steamAppId: hit.steamAppId };
        return hit?.xboxProductId ? { xboxProductId: hit.xboxProductId } : {};
      })
      .catch((e) => {
        console.error("game art name match failed", e);
        nameMatches.delete(key);
        return {};
      });
    nameMatches.set(key, p);
  }
  return p;
}

/** The saved store link, else a same-name store listing for games added without one. */
export function useArtStore(gameId: string | null, name: string | undefined, store: StoreRef): StoreRef {
  const ref = storeRefFor(gameId, store);
  const linked = ref.steamAppId != null || ref.xboxProductId != null || (gameId != null && gameId in BUILTIN_GAME_DETAILS);
  const lookup = !linked && name ? name : null;
  const [match, setMatch] = useState<{ name: string; ref: StoreRef } | null>(null);
  useEffect(() => {
    if (!lookup) return;
    let cancelled = false;
    void matchByName(lookup).then((found) => {
      if (!cancelled) setMatch({ name: lookup, ref: found });
    });
    return () => {
      cancelled = true;
    };
  }, [lookup]);
  return lookup && match?.name === lookup ? match.ref : ref;
}

export type GameArtSources = { cover: string[]; hero: string[] };

/** Cover and hero candidates for a game, best first, from whichever store knows it. */
export function useGameArt(gameId: string | null, store: StoreRef): GameArtSources {
  const steam = store.steamAppId ?? null;
  const steamArt = useSteamArt(steam);
  const { details } = useGameDetails(steam == null ? gameId : null, steam == null ? store : {});
  const local = useBuiltinArt(steam == null ? gameId : null);
  if (steam != null) return { cover: steamArt?.cover ?? [], hero: steamArt?.hero ?? [] };
  const pick = (...s: (string | null | undefined)[]) => s.filter((x): x is string => Boolean(x));
  return { cover: pick(details?.cover, local?.cover), hero: pick(details?.hero, local?.hero) };
}
