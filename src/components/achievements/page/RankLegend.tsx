import { RANK_NAME, type AchievementRank, type AchievementTier } from "../achievementCatalog";
import { AchievementEmblem } from "../AchievementFace";

const RANKS: AchievementRank[] = ["starter", "green", "blue", "purple", "orange", "gold", "crimson", "night", "prism"];

const SAMPLES: AchievementTier[] = RANKS.map((rank) => ({
  id: `legend:${rank}`,
  family: "downloads",
  index: 0,
  threshold: 0,
  rank,
  title: RANK_NAME[rank],
  short: "",
}));

/** The colophon: every rank's art in ladder order, so the locked prints above have something to promise. */
export function RankLegend() {
  return (
    <footer className="ach-legend">
      <p className="ach-kicker">The ranks</p>
      <ol>
        {SAMPLES.map((t) => (
          <li key={t.rank}>
            <AchievementEmblem tier={t} size={40} locked={false} />
            <span>{t.title}</span>
          </li>
        ))}
      </ol>
    </footer>
  );
}
