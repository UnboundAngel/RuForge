import { useState } from "react";
import { cn } from "@/lib/utils";
import { rankTooltip, type ResolvedRank } from "../../lib/ranks/resolve";
import { RankDialog } from "./RankDialog";
import { RankEmblem } from "./RankEmblem";

/** A quiet row of small medals. Each opens the rank dialog on its own ladder; unranked ones sit muted. */
export function RankBoard({ ranks, className }: { ranks: readonly ResolvedRank[]; className?: string }) {
  const [open, setOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  if (!ranks.length) return null;
  return (
    <>
      <div className={cn("flex items-center gap-0.5", className)} role="group" aria-label="Ranks">
        {ranks.map((rank) => (
          <button
            key={rank.category.id}
            type="button"
            aria-label={`${rank.category.label} rank`}
            data-tooltip={rankTooltip(rank)}
            onClick={() => {
              setSelectedId(rank.category.id);
              setOpen(true);
            }}
            className="group flex h-8 w-8 items-center justify-center rounded-full transition-colors duration-150 hover:bg-[color:var(--rf-well-raised)] focus-visible:bg-[color:var(--rf-well-raised)] focus-visible:outline-none"
          >
            <RankEmblem
              glyph={rank.category.glyph}
              tier={rank.tier}
              size={22}
              className="transition-transform duration-150 ease-out group-hover:scale-110 group-focus-visible:scale-110"
            />
          </button>
        ))}
      </div>
      <RankDialog ranks={ranks} selectedId={selectedId} onSelect={setSelectedId} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
