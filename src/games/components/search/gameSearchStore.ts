import { create } from "zustand";
import { keepAcrossHmr } from "@/store/keepAcrossHmr";
import type { FeedVideo } from "@/components/library/youtubeFeed";
import { gameVideoSearch } from "../../lib/gameVideos";
import {
  type NetworkShelfId,
  NEW_SHELF_MONTH_RESULTS_SP,
  NEW_SHELF_RESULTS_SP,
  SHELF_TTL_MS,
  filterBlockedShelfTitles,
  mergeNewShelfFetches,
  mergeShelfVideos,
  readCachedShelf,
  shouldWidenNewShelf,
  writeCachedShelf,
} from "../gameSearchShelves";

type SearchState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "failed"; error: string }
  | { status: "ready"; results: FeedVideo[] };

export type NetShelf = { status: "loading" | "ready" | "failed"; items: FeedVideo[] };

export const IDLE: SearchState = { status: "idle" };
export const NET_LOADING: NetShelf = { status: "loading", items: [] };

/** Survives tab switches on the same game; a different game starts clean. */
export const useGameSearch = keepAcrossHmr(import.meta.hot, () => create<{
  gameId: string | null;
  draft: string;
  ran: string | null;
  state: SearchState;
  shelvesGameId: string | null;
  guides: NetShelf;
  newThisWeek: NetShelf;
}>(() => ({
  gameId: null,
  draft: "",
  ran: null,
  state: IDLE,
  shelvesGameId: null,
  guides: NET_LOADING,
  newThisWeek: NET_LOADING,
})));

type SearchPatch = Partial<{
  draft: string;
  ran: string | null;
  state: SearchState;
  shelvesGameId: string | null;
  guides: NetShelf;
  newThisWeek: NetShelf;
}>;

export function patchSearch(gameId: string, patch: SearchPatch) {
  const fresh = useGameSearch.getState().gameId !== gameId;
  useGameSearch.setState(
    fresh
      ? {
          gameId,
          draft: "",
          ran: null,
          state: IDLE,
          shelvesGameId: null,
          guides: NET_LOADING,
          newThisWeek: NET_LOADING,
          ...patch,
        }
      : patch,
  );
}

function shelfKey(id: NetworkShelfId): "guides" | "newThisWeek" {
  return id === "guides" ? "guides" : "newThisWeek";
}

async function loadGuidesShelf(gameId: string, gameName: string, force: boolean) {
  const key = shelfKey("guides");
  const cached = readCachedShelf(gameId, "guides");
  const fresh = !force && cached != null && Date.now() - cached.at < SHELF_TTL_MS;
  if (cached) {
    patchSearch(gameId, {
      [key]: { status: fresh ? "ready" : "loading", items: filterBlockedShelfTitles(cached.items) },
    });
    if (fresh) return;
  } else {
    patchSearch(gameId, { [key]: NET_LOADING });
  }

  try {
    const batches = await Promise.all(
      ["guide", "tips and tricks"].map((q) => gameVideoSearch(gameName, q)),
    );
    const raw = filterBlockedShelfTitles(mergeShelfVideos(batches));
    writeCachedShelf(gameId, "guides", raw);
    if (useGameSearch.getState().gameId !== gameId) return;
    patchSearch(gameId, { [key]: { status: "ready", items: raw } });
  } catch (e) {
    console.error("game shelf guides failed", e);
    if (useGameSearch.getState().gameId !== gameId) return;
    if (cached) {
      patchSearch(gameId, { [key]: { status: "ready", items: filterBlockedShelfTitles(cached.items) } });
    } else {
      patchSearch(gameId, { [key]: { status: "failed", items: [] } });
    }
  }
}

async function loadNewShelf(gameId: string, gameName: string, force: boolean) {
  const key = shelfKey("new");
  const cached = readCachedShelf(gameId, "new");
  const fresh = !force && cached != null && Date.now() - cached.at < SHELF_TTL_MS;
  if (cached) {
    patchSearch(gameId, {
      [key]: { status: fresh ? "ready" : "loading", items: filterBlockedShelfTitles(cached.items) },
    });
    if (fresh) return;
  } else {
    patchSearch(gameId, { [key]: NET_LOADING });
  }

  try {
    const weekRaw = await gameVideoSearch(gameName, "", undefined, NEW_SHELF_RESULTS_SP);
    let items = filterBlockedShelfTitles(weekRaw);
    if (shouldWidenNewShelf(items)) {
      const monthRaw = await gameVideoSearch(gameName, "", undefined, NEW_SHELF_MONTH_RESULTS_SP);
      items = mergeNewShelfFetches(items, filterBlockedShelfTitles(monthRaw));
    }
    writeCachedShelf(gameId, "new", items);
    if (useGameSearch.getState().gameId !== gameId) return;
    patchSearch(gameId, { [key]: { status: "ready", items } });
  } catch (e) {
    console.error("game shelf new failed", e);
    if (useGameSearch.getState().gameId !== gameId) return;
    if (cached) {
      patchSearch(gameId, { [key]: { status: "ready", items: filterBlockedShelfTitles(cached.items) } });
    } else {
      patchSearch(gameId, { [key]: { status: "failed", items: [] } });
    }
  }
}

export function loadShelves(gameId: string, gameName: string, force = false) {
  patchSearch(gameId, { shelvesGameId: gameId });
  void loadGuidesShelf(gameId, gameName, force);
  void loadNewShelf(gameId, gameName, force);
}
