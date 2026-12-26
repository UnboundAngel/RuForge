import { Lock } from "@/components/icons/blade/icons";
import { SettingsModalShell } from "@/components/settings/SettingsModalShell";
import { cn } from "@/lib/utils";
import { amountLabel, nextLabel, valueLabel, type ResolvedRank } from "../../lib/ranks/resolve";
import { RankProgress } from "./RankProgress";
import { tierLine } from "./rankLabels";
import { RankEmblem } from "./RankEmblem";
import { tierColor } from "./rankLabels";

function rankName(rank: ResolvedRank): string {
  return rank.tier >= 0 ? rank.category.tiers[rank.tier].name : "Unranked";
}

/** Every rank on the board in a rail, and the picked one with all its tiers laid out. */
export function RankDialog({
  ranks,
  selectedId,
  onSelect,
  open,
  onClose,
}: {
  ranks: readonly ResolvedRank[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  open: boolean;
  onClose: () => void;
}) {
  const rank = ranks.find((r) => r.category.id === selectedId) ?? null;
  if (!rank) return null;
  const { category, tier } = rank;
  return (
    <SettingsModalShell
      open={open}
      onClose={onClose}
      titleId="rank-dialog-title"
      title={category.label}
      eyebrow={null}
      maxWidthClass="max-w-[760px]"
      bodyClassName="pt-3 pb-6"
    >
      <div className="grid grid-cols-[180px_minmax(0,1fr)] gap-5">
        <nav className="flex flex-col gap-1">
          {ranks.map((r) => {
            const active = r.category.id === category.id;
            return (
              <button
                key={r.category.id}
                type="button"
                onClick={() => onSelect(r.category.id)}
                className={cn(
                  "flex items-center gap-3 rounded-[14px] px-2.5 py-2 text-left transition-colors",
                  active ? "bg-[color:var(--rf-well-raised)]" : "hover:bg-[color:var(--rf-well-raised)]",
                )}
              >
                <RankEmblem glyph={r.category.glyph} tier={r.tier} size={34} />
                <span className="min-w-0">
                  <span className={cn("block truncate text-[12px] font-semibold", active ? "text-stone-50" : "text-stone-300")}>
                    {r.category.label}
                  </span>
                  <span className="block truncate text-[11px] font-medium text-stone-400">{rankName(r)}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="min-w-0">
          <div className="flex items-center gap-5">
            <RankEmblem glyph={category.glyph} tier={tier} size={96} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[32px] leading-tight font-extrabold tracking-[-0.02em] text-stone-50">
                {rankName(rank)}
              </p>
              <p className="text-[13px] font-medium text-stone-300">{valueLabel(rank)}</p>
              <p className="mt-1 text-[12px] font-bold tabular-nums" style={{ color: tier >= 0 ? tierColor(tier) : undefined }}>
                {tierLine(rank)}
              </p>
            </div>
          </div>
          <RankProgress rank={rank} className="mt-5" />
          <div className="mt-2 flex items-baseline justify-between gap-4 text-[12px]">
            <p className="min-w-0 font-medium text-stone-400">{rank.note}</p>
            <p className="shrink-0 font-semibold text-stone-300">{nextLabel(rank)}</p>
          </div>

          <ol className="mt-5 grid grid-cols-4 gap-2">
            {category.tiers.map((t, i) => {
              const reached = i <= tier;
              return (
                <li
                  key={t.name}
                  className={cn(
                    "flex flex-col items-center rounded-[16px] px-2 pt-3 pb-2.5 text-center",
                    i === tier && "bg-[color:var(--rf-well-raised)]",
                  )}
                >
                  <RankEmblem glyph={category.glyph} tier={i} locked={!reached} size={48} />
                  <p className={cn("mt-2 w-full truncate text-[12px] font-semibold", reached ? "text-stone-50" : "text-stone-300")}>
                    {t.name}
                  </p>
                  <p className="flex items-center gap-1 text-[11px] font-medium text-stone-400 tabular-nums">
                    {reached ? null : <Lock size={10} aria-hidden />}
                    {amountLabel(category.unit, t.at)}
                  </p>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </SettingsModalShell>
  );
}
