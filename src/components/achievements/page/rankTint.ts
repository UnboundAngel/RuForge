import type { AchievementRank } from "../achievementCatalog";

/** The light each rank's art is built around, for the rank label in a plate's caption. */
export const RANK_TINT: Record<AchievementRank, string> = {
  starter: "#d9ccb4",
  green: "#9be564",
  blue: "#7aa2ff",
  purple: "#d08cff",
  orange: "#ffa35c",
  gold: "#ffe07a",
  crimson: "#ff7d8a",
  night: "#ff6ad6",
  prism: "#9ff3ff",
};
