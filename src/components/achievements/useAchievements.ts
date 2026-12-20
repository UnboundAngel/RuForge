import { useCallback, useEffect, useState } from "react";
import { statsMilestones, statsStreaks, statsSummary } from "@/lib/activityStats";
import { onMilestoneNotesDrained } from "@/lib/statsMilestonesHost";
import {
  FAMILIES,
  FAMILY_ORDER,
  STARTER_HINTS,
  TOTAL_ACHIEVEMENTS,
  type AchievementFamily,
  type AchievementTier,
  type FamilyDef,
} from "./achievementCatalog";

export type FamilyProgress = {
  def: FamilyDef;
  /** The running total the tiers are judged against. */
  value: number;
  /** Per tier, when it was reached, or null while locked. */
  reachedAt: (number | null)[];
  best: AchievementTier | null;
  bestAt: number | null;
  next: AchievementTier | null;
  /** 0 to 1 from the last reached threshold (or zero) to the next one. */
  progress: number;
  /** "120 downloads to go", or null once the family is complete. */
  toGo: string | null;
};

export type AchievementsState = {
  families: FamilyProgress[];
  collected: number;
  total: number;
};

/** The starters unlock in any order, so the chase is the first one still open, not the one after the latest. */
function starterProgress(def: FamilyDef, reachedAt: (number | null)[]): FamilyProgress {
  const done = reachedAt.filter((at) => at != null).length;
  let bestIndex = -1;
  reachedAt.forEach((at, i) => {
    if (at != null && (bestIndex < 0 || at >= (reachedAt[bestIndex] ?? 0))) bestIndex = i;
  });
  const next = def.tiers[reachedAt.findIndex((at) => at == null)] ?? null;
  return {
    def,
    value: done,
    reachedAt,
    best: bestIndex >= 0 ? def.tiers[bestIndex] : null,
    bestAt: bestIndex >= 0 ? reachedAt[bestIndex] : null,
    next,
    progress: done / def.tiers.length,
    toGo: next ? (STARTER_HINTS[next.id] ?? null) : null,
  };
}

export function familyProgress(family: AchievementFamily, value: number, crossed: Map<string, number>): FamilyProgress {
  const def = FAMILIES[family];
  const reachedAt = def.tiers.map((t) => crossed.get(t.id) ?? null);
  if (family === "starter") return starterProgress(def, reachedAt);
  let bestIndex = -1;
  reachedAt.forEach((at, i) => {
    if (at != null) bestIndex = i;
  });
  const best = bestIndex >= 0 ? def.tiers[bestIndex] : null;
  const next = def.tiers[bestIndex + 1] ?? null;
  const floor = best?.threshold ?? 0;
  const progress = next ? Math.min(1, Math.max(0, (value - floor) / (next.threshold - floor))) : 1;
  const left = next ? next.threshold - value : 0;
  return {
    def,
    value,
    reachedAt,
    best,
    bestAt: bestIndex >= 0 ? reachedAt[bestIndex] : null,
    next,
    progress,
    toGo: next ? (left > 0 ? `${def.unit(left)} to go` : "Unlocking") : null,
  };
}

/** Collected families lead, highest tier first; untouched families follow in catalog order. Starters rank below every ladder tier. */
export function showcaseOrder(families: FamilyProgress[]): FamilyProgress[] {
  const rank = (f: FamilyProgress) => (f.def.family === "starter" ? -1 : (f.best?.index ?? -1));
  return [...families].sort((a, b) => rank(b) - rank(a) || (b.bestAt ?? 0) - (a.bestAt ?? 0));
}

// The profile row and the full page read the same numbers; keeping the last load avoids an empty flash on the swap.
let lastState: AchievementsState | null = null;

async function loadAchievements(): Promise<AchievementsState> {
  const [rows, summary, streaks] = await Promise.all([statsMilestones(), statsSummary("all"), statsStreaks()]);
  const crossed = new Map(rows.map((r) => [r.id, r.crossedAt]));
  const c = summary.current;
  const values: Record<AchievementFamily, number> = {
    starter: 0,
    downloads: c.downloads.value,
    data: c.downloadBytes.value,
    watch: c.watchSec.value / 3600,
    listen: c.listenSec.value / 3600,
    streak: streaks.bestDayStreak.value,
    playlists: c.playlistImports.value,
  };
  const families = FAMILY_ORDER.map((f) => familyProgress(f, values[f], crossed));
  const collected = families.reduce((n, f) => n + f.reachedAt.filter((at) => at != null).length, 0);
  return { families, collected, total: TOTAL_ACHIEVEMENTS };
}

export type AchievementsLoad = {
  state: AchievementsState | null;
  /** True only when nothing has ever loaded; a later failure keeps showing the last good state. */
  failed: boolean;
  retry: () => void;
};

export function useAchievements(): AchievementsLoad {
  const [state, setState] = useState(lastState);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () =>
      loadAchievements()
        .then((s) => {
          lastState = s;
          if (!alive) return;
          setState(s);
          setFailed(false);
        })
        .catch((e) => {
          console.warn("[achievements] load failed", e);
          if (alive) setFailed(true);
        });
    void load();
    const off = onMilestoneNotesDrained(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setFailed(false);
    setAttempt((n) => n + 1);
  }, []);

  return { state, failed: failed && state == null, retry };
}
