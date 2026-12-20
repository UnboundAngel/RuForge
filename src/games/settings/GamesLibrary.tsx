import { useState } from "react";
import { Plus } from "lucide-react";
import { useRuforgeStore } from "../../store/ruforgeStore";
import { HoverMarqueeText } from "../../components/music/HoverMarqueeText";
import { useGameIcons } from "../hooks/useGameIcons";
import type { GameRecord } from "../lib/games";
import { cn } from "../../lib/utils";
import { AddGameModal } from "../components/AddGameModal";
import { GameCover, PosterButton } from "../components/GameArt";
import { openAddGamePage, openGamePage, type GameDraft } from "../components/gamePageStore";

function cardMeta(game: GameRecord, detectionOn: boolean): string {
  if (!detectionOn || !game.enabled) return "Off";
  return [game.autoGhost ? "Auto-ghost" : "Detect only", game.layout ? "Layout saved" : null]
    .filter(Boolean)
    .join(" · ");
}

/** Game pages live in the Games view, so a poster here closes Settings and goes there. */
function goToGames(open: () => void): void {
  const store = useRuforgeStore.getState();
  store.closeSettings();
  if (store.navMode === "music") store.setNavMode("default");
  store.setActiveTab("games");
  open();
}

export function GamesLibrary() {
  const games = useRuforgeStore((s) => s.settings.games);
  const detectionOn = useRuforgeStore((s) => s.settings.gameDetectionEnabled);
  const icons = useGameIcons();
  const [searchOpen, setSearchOpen] = useState(false);

  return (
    <>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(124px,1fr))] gap-x-4 gap-y-5">
        {games.map((game) => {
          const live = detectionOn && game.enabled;
          return (
            <PosterButton
              key={game.id}
              onClick={() => goToGames(() => openGamePage(game.id))}
              poster={
                <GameCover
                  gameId={game.id}
                  name={game.name}
                  store={{ steamAppId: game.steamAppId, xboxProductId: game.xboxProductId }}
                  icon={icons[game.id] ?? null}
                  className={cn(
                    "bg-[color:var(--rf-field)] transition-[filter,opacity] duration-150 [--rf-art-r:16px]",
                    !live && "opacity-45 grayscale",
                  )}
                />
              }
              title={<HoverMarqueeText text={game.name} />}
              meta={cardMeta(game, detectionOn)}
            />
          );
        })}
        <PosterButton
          onClick={() => setSearchOpen(true)}
          poster={
            <span className="flex aspect-[2/3] items-center justify-center rounded-[16px] bg-[color:var(--rf-field)] text-stone-500 transition-colors group-hover:text-[color:var(--accent)] group-focus-visible:text-[color:var(--accent)]">
              <Plus size={28} strokeWidth={2.25} />
            </span>
          }
          title="Add game"
          meta="Search the stores"
        />
      </div>
      <AddGameModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onChoose={(draft: GameDraft) => {
          setSearchOpen(false);
          goToGames(() => openAddGamePage(draft));
        }}
      />
    </>
  );
}
