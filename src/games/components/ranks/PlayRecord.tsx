import type { GameRankRow } from "../../lib/ranks/rankStats";
import { formatDay, formatPlayTime, type ResolvedRank } from "../../lib/ranks/resolve";
import { RankBoard } from "./RankBoard";

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <p className="truncate font-display text-[20px] leading-tight font-extrabold text-stone-50 tabular-nums">{value}</p>
      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-stone-400">{label}</p>
    </div>
  );
}

/** Your own numbers for one game as a quiet strip, with the medals this game can give at the end. */
export function PlayRecord({
  row,
  ranks,
  detectionOn,
}: {
  row: GameRankRow | null;
  ranks: readonly ResolvedRank[];
  detectionOn: boolean;
}) {
  const played = (row?.playSec ?? 0) > 0;
  return (
    <section className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 rounded-[20px] bg-[color:var(--rf-well-raised)] px-5 py-4">
      {played ? (
        <div className="flex flex-wrap gap-x-8 gap-y-3">
          <Stat label="Time played" value={formatPlayTime(row?.playSec ?? 0)} />
          {/* Games known only from Steam's playtime have no sessions RuForge saw. */}
          {row?.sessions ? <Stat label="Sessions" value={String(row.sessions)} /> : null}
          {row?.daysPlayed ? <Stat label="Days" value={String(row.daysPlayed)} /> : null}
          <Stat label="Last played" value={formatDay(row?.lastPlayed ?? null)} />
        </div>
      ) : (
        <p className="text-[12px] font-medium text-stone-400">
          {detectionOn
            ? "Not played yet. Play it while RuForge is open and the time shows up here."
            : "Game detection is off, so play time isn't logged. Turn it on in the game's settings."}
        </p>
      )}
      <RankBoard ranks={ranks} className="-my-1" />
    </section>
  );
}
