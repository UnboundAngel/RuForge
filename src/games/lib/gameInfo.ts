import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

export type GameScreenshot = { thumb: string; full: string };

/** Store page facts from `game_details` (Steam) or `game_details_xbox` (Microsoft Store); built-ins ship a fallback. */
export type GameDetails = {
  steamAppId?: number | null;
  xboxProductId?: string | null;
  cover?: string | null;
  hero?: string | null;
  storeUrl?: string | null;
  rating?: number | null;
  ratingCount?: number | null;
  packageFamily?: string | null;
  name: string;
  description: string;
  genres: string[];
  features: string[];
  developers: string[];
  publishers: string[];
  releaseDate?: string | null;
  website?: string | null;
  header?: string | null;
  screenshots: GameScreenshot[];
  platforms: string[];
  recommendations?: number | null;
  metacritic?: number | null;
};

const STEAM_ASSETS = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";

/** Library art by app id. Not every game has every piece, so each is a fallback chain. */
export function steamArt(appId: number) {
  const base = `${STEAM_ASSETS}/${appId}`;
  return {
    cover: [`${base}/library_600x900_2x.jpg`, `${base}/library_600x900.jpg`],
    hero: [`${base}/library_hero.jpg`, `${base}/header.jpg`],
    logo: [`${base}/logo.png`],
    header: [`${base}/header.jpg`],
  };
}

export function steamStoreUrl(appId: number): string {
  return `https://store.steampowered.com/app/${appId}/`;
}

const MINECRAFT_FEATURES = ["Single-player", "Multi-player", "Online Co-op"];

export const BUILTIN_GAME_DETAILS: Readonly<Record<string, GameDetails>> = {
  "minecraft-bedrock": {
    name: "Minecraft Bedrock",
    description:
      "The edition of Minecraft for Windows, consoles and phones. Explore, mine and build in endless blocky worlds, alone or with friends across every platform it runs on.",
    genres: ["Sandbox", "Survival", "Adventure"],
    features: [...MINECRAFT_FEATURES, "Cross-Platform Multiplayer"],
    developers: ["Mojang Studios"],
    publishers: ["Xbox Game Studios"],
    website: "https://www.minecraft.net/",
    screenshots: [],
    platforms: ["Windows"],
  },
  "minecraft-java": {
    name: "Minecraft Java",
    description:
      "The original Minecraft for PC, launched from the Minecraft Launcher. Explore, mine and build in endless blocky worlds, with mods and community servers.",
    genres: ["Sandbox", "Survival", "Adventure"],
    features: MINECRAFT_FEATURES,
    developers: ["Mojang Studios"],
    publishers: ["Mojang Studios"],
    website: "https://www.minecraft.net/",
    screenshots: [],
    platforms: ["Windows", "macOS", "Linux"],
  },
};

/** Data URLs cut from a built-in's local splash: a wide banner and a full-bleed 2:3 poster. */
export type BuiltinArt = { hero: string; cover: string };

/** A miss is remembered this long, so opening the dialog does not rescan drives each time. */
const ART_MISS_TTL_MS = 5 * 60 * 1000;

const artCache = new Map<string, { art: Promise<BuiltinArt | null>; missedAt: number | null }>();

function loadBuiltinArt(gameId: string): Promise<BuiltinArt | null> {
  const hit = artCache.get(gameId);
  if (hit && (hit.missedAt === null || Date.now() - hit.missedAt < ART_MISS_TTL_MS)) return hit.art;
  const entry: { art: Promise<BuiltinArt | null>; missedAt: number | null } = {
    art: invoke<BuiltinArt | null>("game_art_get", { id: gameId }).catch(() => null),
    missedAt: null,
  };
  void entry.art.then((a) => {
    if (!a) entry.missedAt = Date.now();
  });
  artCache.set(gameId, entry);
  return entry.art;
}

/** Null until loaded, and for games that aren't built-in or aren't installed. */
export function useBuiltinArt(gameId: string | null): BuiltinArt | null {
  const [art, setArt] = useState<BuiltinArt | null>(null);
  useEffect(() => {
    setArt(null);
    if (!gameId || !BUILTIN_GAME_DETAILS[gameId]) return;
    let cancelled = false;
    void loadBuiltinArt(gameId).then((a) => {
      if (!cancelled) setArt(a);
    });
    return () => {
      cancelled = true;
    };
  }, [gameId]);
  return art;
}

/** Built-ins aren't on Steam; their Microsoft Store listings carry the art and screenshots. */
const BUILTIN_XBOX_IDS: Readonly<Record<string, string>> = {
  "minecraft-bedrock": "9NBLGGH2JHXJ",
  "minecraft-java": "9NXP44L49SHJ",
};

export type StoreRef = { steamAppId?: number; xboxProductId?: string };

/** Which store page a game reads from. Steam wins when a game has both. */
export function storeRefFor(gameId: string | null, ref: StoreRef): StoreRef {
  if (ref.steamAppId != null) return { steamAppId: ref.steamAppId };
  const xbox = ref.xboxProductId ?? (gameId ? BUILTIN_XBOX_IDS[gameId] : undefined);
  return xbox ? { xboxProductId: xbox } : {};
}

const detailsCache = new Map<string, Promise<GameDetails>>();

function loadDetails(ref: StoreRef): Promise<GameDetails> | null {
  const key = ref.steamAppId != null ? `steam:${ref.steamAppId}` : ref.xboxProductId ? `xbox:${ref.xboxProductId}` : null;
  if (!key) return null;
  let p = detailsCache.get(key);
  if (!p) {
    p =
      ref.steamAppId != null
        ? invoke<GameDetails>("game_details", { steamAppId: ref.steamAppId })
        : invoke<GameDetails>("game_details_xbox", { productId: ref.xboxProductId });
    p.catch(() => detailsCache.delete(key));
    detailsCache.set(key, p);
  }
  return p;
}

/**
 * Built-ins keep their own name, text and genres (store listings are bundles with marketing
 * copy) and take art, screenshots, dates and ratings from the store.
 */
function withBuiltinText(store: GameDetails, builtin: GameDetails): GameDetails {
  return {
    ...store,
    name: builtin.name,
    description: builtin.description,
    genres: builtin.genres,
    features: builtin.features,
    developers: builtin.developers,
    publishers: builtin.publishers,
    platforms: builtin.platforms,
    website: builtin.website ?? store.website,
  };
}

export type GameDetailsState = { details: GameDetails | null; loading: boolean; failed: boolean };

/**
 * Store info by Steam app id or Microsoft Store id. Built-ins keep their own name and fall back
 * to the shipped details when the store can't be reached.
 */
export function useGameDetails(gameId: string | null, store: StoreRef): GameDetailsState {
  const builtin = gameId ? BUILTIN_GAME_DETAILS[gameId] : undefined;
  const ref = storeRefFor(gameId, store);
  const [state, setState] = useState<GameDetailsState>({ details: null, loading: false, failed: false });

  useEffect(() => {
    const p = loadDetails({ steamAppId: ref.steamAppId, xboxProductId: ref.xboxProductId });
    if (!p) {
      setState({ details: null, loading: false, failed: false });
      return;
    }
    let cancelled = false;
    setState({ details: null, loading: true, failed: false });
    p.then((details) => {
      if (!cancelled) setState({ details, loading: false, failed: false });
    }).catch((e) => {
      console.error("game details failed", e);
      if (!cancelled) setState({ details: null, loading: false, failed: true });
    });
    return () => {
      cancelled = true;
    };
  }, [ref.steamAppId, ref.xboxProductId]);

  if (!builtin) return state;
  if (state.details) return { ...state, details: withBuiltinText(state.details, builtin) };
  if (state.loading) return state;
  return { details: builtin, loading: false, failed: false };
}
