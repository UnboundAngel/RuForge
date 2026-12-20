import { DismissPill } from "@/components/ui/DismissPill";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** Explorer title-band scope pill; renders nothing when no game scope is active. */
export function ExplorerGameScopePill() {
  const scopeGameName = useRuforgeStore((s) => {
    const scope = s.explorerGameScope;
    return scope ? s.settings.games.find((g) => g.id === scope.gameId)?.name ?? null : null;
  });
  const setExplorerGameScope = useRuforgeStore((s) => s.setExplorerGameScope);

  if (!scopeGameName) return null;

  return (
    <DismissPill
      className="ml-2"
      label={`${scopeGameName} scope`}
      dismissTooltip="End scope"
      onDismiss={() => setExplorerGameScope(null)}
    />
  );
}
