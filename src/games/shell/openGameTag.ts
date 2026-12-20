import { useRuforgeStore } from "@/store/ruforgeStore";
import { openGamePage } from "../components/gamePageStore";
import { tagDestination } from "../lib/gamesRoute";

/** True when the tag opened a Games page (caller should stop). */
export function openGameTag(tagId: string): boolean {
  const dest = tagDestination(tagId);
  if (dest.view !== "games") return false;
  const store = useRuforgeStore.getState();
  if (store.navMode === "music") store.setNavMode("default");
  store.setActiveTab("games");
  openGamePage(dest.gameId, dest.tab);
  return true;
}
