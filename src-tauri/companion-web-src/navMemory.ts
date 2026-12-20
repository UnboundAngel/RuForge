import { useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";
import type { Group, StackPage } from "./library";
import { readLS, writeLS } from "./playerPrefs";
import { TAB_ORDER, type CompanionItem, type HomeChip, type Tab } from "./types";

const NAV_KEY = "rf_companion_nav";

type SavedPage = string | (Omit<Group, "items" | "cover"> & { ids: string[]; coverId: string | null });
type Saved = { tab: Tab; stack: SavedPage[]; chip?: HomeChip };
const CHIPS: HomeChip[] = ["all", "music", "videos"];

function readSaved(): Saved | null {
  try {
    const v = JSON.parse(readLS(NAV_KEY, "null")) as Saved | null;
    return v && TAB_ORDER.includes(v.tab) && Array.isArray(v.stack) ? v : null;
  } catch {
    return null;
  }
}

/** iOS drops a backgrounded Home Screen app and relaunches it cold, so the tab would reset to Home. */
export function savedTab(): Tab {
  return readSaved()?.tab ?? "home";
}

/** Same for Home's filter: a relaunch that drops Music back to For you reads as the page rebuilding. */
export function savedChip(): HomeChip {
  const chip = readSaved()?.chip;
  return chip && CHIPS.includes(chip) ? chip : "all";
}

const toSaved = (page: StackPage): SavedPage => {
  if (typeof page === "string") return page;
  const { items, cover, ...rest } = page;
  return { ...rest, ids: items.map((i) => i.id), coverId: cover?.id ?? null };
};

// Pages are stored as ids so a reopened album shows the catalog as it is now, minus anything removed.
function fromSaved(saved: SavedPage[], byId: Map<string, CompanionItem>): StackPage[] {
  const out: StackPage[] = [];
  for (const page of saved) {
    if (typeof page === "string") {
      out.push(page as StackPage);
      continue;
    }
    const { ids, coverId, ...rest } = page;
    const items = ids.flatMap((id) => byId.get(id) ?? []);
    if (items.length === 0) break;
    out.push({ ...rest, items, cover: (coverId && byId.get(coverId)) || items[0]! });
  }
  return out;
}

/**
 * Restores the pushed pages once the catalog is in, then remembers every tab and page change.
 * Returns a key for the page stack: it changes once on restore so the reopened page mounts in place
 * instead of sliding in. The layout effect lands it before the first paint of the shell.
 */
export function useNavMemory(
  tab: Tab,
  chip: HomeChip,
  stack: StackPage[],
  items: CompanionItem[],
  setStack: Dispatch<SetStateAction<StackPage[]>>,
): string {
  const restored = useRef(false);
  const [stackKey, setStackKey] = useState("cold");

  useLayoutEffect(() => {
    if (restored.current || items.length === 0) return;
    restored.current = true;
    const saved = readSaved();
    if (!saved?.stack.length) return;
    const pages = fromSaved(saved.stack, new Map(items.map((i) => [i.id, i])));
    if (!pages.length) return;
    setStack(pages);
    setStackKey("restored");
  }, [items, setStack]);

  useEffect(() => {
    // Until the catalog lands the stack is still empty, so keep the saved pages rather than wiping them.
    const pages = restored.current ? stack.map(toSaved) : (readSaved()?.stack ?? []);
    writeLS(NAV_KEY, JSON.stringify({ tab, stack: pages, chip } satisfies Saved));
  }, [tab, chip, stack]);

  return stackKey;
}
