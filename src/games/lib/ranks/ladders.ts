/**
 * Every rank ladder in one table. Thresholds are in the ladder's own unit (games, hours, months,
 * videos); `rankValue` converts the raw stats. Each ladder has seven tiers so the tier colors line
 * up across categories: the same step reads as the same standing everywhere.
 */

export type RankScope = "global" | "game";
export type RankUnit = "games" | "hours" | "months" | "videos";
export type RankGlyph = "compass" | "hourglass" | "sprout" | "lens" | "gamepad" | "tome";
export type RankCategoryId = "variety" | "playTime" | "accountAge" | "watchTime" | "gameTime" | "gameVideos";

export type RankTier = { name: string; at: number };

export type RankCategory = {
  id: RankCategoryId;
  label: string;
  scope: RankScope;
  unit: RankUnit;
  /** Verb after the number: "40 games played", "12 hours watched". */
  verb: string;
  glyph: RankGlyph;
  tiers: readonly RankTier[];
};

/** Copper to ruby, one step per tier. Fixed so a rank looks the same whatever the user's accent. */
export const TIER_COLORS = ["#b98d6a", "#d08a4e", "#c9d2dc", "#e6b64a", "#4fc59a", "#5aa6ef", "#b385f2"] as const;

export const RANK_LADDERS: readonly RankCategory[] = [
  {
    id: "variety",
    label: "Game Variety",
    scope: "global",
    unit: "games",
    verb: "played",
    glyph: "compass",
    tiers: [
      { name: "Visitor", at: 1 },
      { name: "Wanderer", at: 3 },
      { name: "Explorer", at: 8 },
      { name: "Drifter", at: 15 },
      { name: "Rover", at: 25 },
      { name: "Voyager", at: 40 },
      { name: "Worldwalker", at: 75 },
    ],
  },
  {
    id: "playTime",
    label: "Game Time",
    scope: "global",
    unit: "hours",
    verb: "played",
    glyph: "hourglass",
    tiers: [
      { name: "Warmed Up", at: 10 },
      { name: "Steady", at: 50 },
      { name: "Devoted", at: 150 },
      { name: "Relentless", at: 400 },
      { name: "Ironclad", at: 1000 },
      { name: "Unshakable", at: 2000 },
      { name: "Eternal", at: 5000 },
    ],
  },
  {
    id: "accountAge",
    label: "Account Age",
    scope: "global",
    unit: "months",
    verb: "with RuForge",
    glyph: "sprout",
    tiers: [
      { name: "Seed", at: 0 },
      { name: "Sprout", at: 3 },
      { name: "Seedling", at: 12 },
      { name: "Sapling", at: 36 },
      { name: "Young Oak", at: 60 },
      { name: "Old Growth", at: 96 },
      { name: "Ancient", at: 144 },
    ],
  },
  {
    id: "watchTime",
    label: "Watch Time",
    scope: "global",
    unit: "hours",
    verb: "watched",
    glyph: "lens",
    tiers: [
      { name: "Spectator", at: 1 },
      { name: "Viewer", at: 10 },
      { name: "Watcher", at: 30 },
      { name: "Analyst", at: 100 },
      { name: "Critic", at: 250 },
      { name: "Sage", at: 600 },
      { name: "Oracle", at: 1500 },
    ],
  },
  {
    id: "gameTime",
    label: "Time in Game",
    scope: "game",
    unit: "hours",
    verb: "played",
    glyph: "gamepad",
    tiers: [
      { name: "Newcomer", at: 1 },
      { name: "Familiar", at: 10 },
      { name: "Regular", at: 40 },
      { name: "Seasoned", at: 100 },
      { name: "Veteran", at: 300 },
      { name: "Master", at: 700 },
      { name: "Legend", at: 1500 },
    ],
  },
  {
    id: "gameVideos",
    label: "Videos Watched",
    scope: "game",
    unit: "videos",
    verb: "watched",
    glyph: "tome",
    tiers: [
      { name: "Curious", at: 1 },
      { name: "Learner", at: 5 },
      { name: "Studied", at: 15 },
      { name: "Scholar", at: 30 },
      { name: "Archivist", at: 60 },
      { name: "Loremaster", at: 120 },
      { name: "Chronicler", at: 250 },
    ],
  },
];

export function laddersFor(scope: RankScope): RankCategory[] {
  return RANK_LADDERS.filter((c) => c.scope === scope);
}
