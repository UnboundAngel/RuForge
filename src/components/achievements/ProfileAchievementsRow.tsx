import { useMemo } from "react";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";
import { AchievementCard } from "./AchievementFace";
import { AchievementsLoadError } from "./AchievementsLoadError";
import { openAchievements } from "./openAchievements";
import { showcaseOrder, useAchievements, type FamilyProgress } from "./useAchievements";

const CARD_W = 150;

/** The Achievements shelf on the Music profile: one card per family, its best tier or the next one to chase. */
export function ProfileAchievementsRow() {
  const { state, failed, retry } = useAchievements();
  const families = useMemo(() => (state ? showcaseOrder(state.families) : []), [state]);

  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="flex items-baseline gap-2.5 text-lg font-bold tracking-tight" style={{ color: "var(--music-text-primary)" }}>
          Achievements
          {state ? (
            <span className="text-sm font-semibold tabular-nums" style={{ color: "var(--music-text-muted)" }}>
              {state.collected} of {state.total}
            </span>
          ) : null}
        </h2>
        <button
          type="button"
          onClick={() => openAchievements()}
          className="shrink-0 text-xs font-semibold transition-opacity hover:opacity-80"
          style={{ color: "var(--music-accent)" }}
        >
          See all
        </button>
      </div>
      {failed ? (
        <AchievementsLoadError onRetry={retry} />
      ) : (
        <EdgeSquishScroll contentClassName="gap-4 pb-2">
          {state ? families.map((f) => <ShelfCard key={f.def.family} fam={f} />) : SKELETON}
        </EdgeSquishScroll>
      )}
    </section>
  );
}

const SKELETON = Array.from({ length: 6 }, (_, i) => (
  <div key={i} className="aspect-[200/280] w-[150px] shrink-0 animate-pulse rounded-[14px] bg-white/[0.06]" />
));

function ShelfCard({ fam }: { fam: FamilyProgress }) {
  const tier = fam.best ?? fam.next ?? fam.def.tiers[0];
  return (
    <button
      type="button"
      onClick={() => openAchievements(fam.def.family)}
      aria-label={`${fam.def.name}: ${tier.title}`}
      className="shrink-0 rounded-[14px] transition-transform duration-150 active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[color:var(--music-accent)]"
    >
      <AchievementCard tier={tier} width={CARD_W} reachedAt={fam.bestAt} sub={fam.best ? undefined : (fam.toGo ?? undefined)} hover />
    </button>
  );
}
