import { useEffect } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { scopeStillApplies } from "../lib/scopeStillApplies";

/** Ends the Explorer game scope on leaving Explorer, or on a search that no longer names the game. */
export function useExplorerGameScopeLifecycle(enabled: boolean) {
  const activeTab = useRuforgeStore((s) => s.activeTab);
  const navMode = useRuforgeStore((s) => s.navMode);
  const lastExplorerUrl = useRuforgeStore((s) => s.lastExplorerUrl);

  // The scope is read via getState, not subscribed: it is set just before Explorer navigates,
  // and checking it against the previous page would end it immediately.
  useEffect(() => {
    if (!enabled) return;
    const s = useRuforgeStore.getState();
    if (s.explorerGameScope && (activeTab !== "explorer" || navMode === "music")) {
      s.setExplorerGameScope(null);
    }
  }, [enabled, activeTab, navMode]);

  useEffect(() => {
    if (!enabled) return;
    const s = useRuforgeStore.getState();
    const scope = s.explorerGameScope;
    if (!scope) return;
    const game = s.settings.games.find((g) => g.id === scope.gameId);
    if (!game || !scopeStillApplies(lastExplorerUrl, game.name)) s.setExplorerGameScope(null);
  }, [enabled, lastExplorerUrl]);
}
