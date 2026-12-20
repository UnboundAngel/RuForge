/** Every achievement family, its tiers and the art each tier wears. Tier ids match `milestones.rs`. */

export type AchievementFamily = "starter" | "downloads" | "data" | "watch" | "listen" | "streak" | "playlists";

export type AchievementRank = "starter" | "green" | "blue" | "purple" | "orange" | "gold" | "crimson" | "night" | "prism";

export type AchievementLook =
  | "locked"
  | "starter"
  | "uncommon"
  | "rare"
  | "rareSmall"
  | "epic"
  | "legendary"
  | "legendaryFlutes"
  | "mythic"
  | "molten"
  | "shadow"
  | "prism";

export type AchievementTier = {
  id: string;
  family: AchievementFamily;
  index: number;
  threshold: number;
  rank: AchievementRank;
  title: string;
  /** Short value for emblem captions: "1K", "250 GB", "30 days". */
  short: string;
};

export type FamilyDef = {
  family: AchievementFamily;
  name: string;
  /** What the progress number counts, for "N to go" lines. */
  unit: (n: number) => string;
  tiers: AchievementTier[];
};

const LADDERS: Record<number, AchievementRank[]> = {
  3: ["purple", "orange", "prism"],
  4: ["blue", "purple", "orange", "prism"],
  6: ["green", "blue", "purple", "orange", "gold", "prism"],
  8: ["green", "blue", "purple", "orange", "gold", "crimson", "night", "prism"],
};

export const RANK_NAME: Record<AchievementRank, string> = {
  starter: "Starter",
  green: "Uncommon",
  blue: "Rare",
  purple: "Epic",
  orange: "Legendary",
  gold: "Mythic",
  crimson: "Molten",
  night: "Shadow",
  prism: "Prism",
};

const fmtInt = (n: number) => Math.round(n).toLocaleString("en-US");
const compact = (n: number) => (n >= 1000 ? `${n / 1000}K` : String(n));
const bytesLabel = (b: number) => (b >= 1e12 ? `${b / 1e12} TB` : `${b / 1e9} GB`);

type Spec = {
  name: string;
  ids: string[];
  thresholds: number[];
  title: (t: number) => string;
  short: (t: number) => string;
  unit: (n: number) => string;
  /** Every tier wears this rank instead of a slice of the ladder. */
  flatRank?: AchievementRank;
};

const STARTER_NAMES = ["download", "listen", "playlist", "follow"];

/** What unlocks each starter, shown on the card the user is chasing. */
export const STARTER_HINTS: Record<string, string> = {
  "starter:download": "Download anything",
  "starter:listen": "Play a song",
  "starter:playlist": "Make a playlist",
  "starter:follow": "Follow a channel",
};

const SPECS: Record<AchievementFamily, Spec> = {
  // Thresholds count how many firsts are in hand; the tiers themselves can unlock in any order.
  starter: {
    name: "Firsts",
    ids: STARTER_NAMES,
    thresholds: [1, 2, 3, 4],
    title: (t) => `First ${STARTER_NAMES[t - 1]}`,
    short: (t) => STARTER_NAMES[t - 1],
    unit: (n) => `${n} more ${n === 1 ? "first" : "firsts"}`,
    flatRank: "starter",
  },
  downloads: {
    name: "Downloads",
    ids: ["100", "500", "1000", "2500", "5000", "10000"],
    thresholds: [100, 500, 1000, 2500, 5000, 10000],
    title: (t) => `${fmtInt(t)} downloads`,
    short: compact,
    unit: (n) => `${fmtInt(n)} ${n === 1 ? "download" : "downloads"}`,
  },
  data: {
    name: "Data pulled",
    ids: ["10gb", "50gb", "100gb", "250gb", "500gb", "1tb", "2tb", "5tb"],
    thresholds: [10e9, 50e9, 100e9, 250e9, 500e9, 1e12, 2e12, 5e12],
    title: (t) => `${bytesLabel(t)} pulled`,
    short: bytesLabel,
    unit: (n) => (n >= 1e12 ? `${(n / 1e12).toFixed(1)} TB` : `${Math.max(1, Math.ceil(n / 1e9))} GB`),
  },
  watch: {
    name: "Watch time",
    ids: ["10h", "50h", "100h", "250h", "500h", "1000h"],
    thresholds: [10, 50, 100, 250, 500, 1000],
    title: (t) => `${t} watch hours`,
    short: (t) => `${compact(t)} h`,
    unit: (n) => `${Math.max(1, Math.ceil(n))} ${Math.ceil(n) === 1 ? "hour" : "hours"}`,
  },
  listen: {
    name: "Listening",
    ids: ["10h", "50h", "100h", "250h", "500h", "1000h"],
    thresholds: [10, 50, 100, 250, 500, 1000],
    title: (t) => `${t} listen hours`,
    short: (t) => `${compact(t)} h`,
    unit: (n) => `${Math.max(1, Math.ceil(n))} ${Math.ceil(n) === 1 ? "hour" : "hours"}`,
  },
  streak: {
    name: "Streaks",
    ids: ["7", "30", "100", "365"],
    thresholds: [7, 30, 100, 365],
    title: (t) => `${t}-day streak`,
    short: (t) => `${t} days`,
    unit: (n) => `${n} ${n === 1 ? "day" : "days"}`,
  },
  playlists: {
    name: "Playlists",
    ids: ["10", "50", "100"],
    thresholds: [10, 50, 100],
    title: (t) => `${t} playlists imported`,
    short: String,
    unit: (n) => `${n} ${n === 1 ? "playlist" : "playlists"}`,
  },
};

export const FAMILY_ORDER: AchievementFamily[] = ["starter", "downloads", "listen", "watch", "data", "streak", "playlists"];

export const FAMILIES: Record<AchievementFamily, FamilyDef> = Object.fromEntries(
  FAMILY_ORDER.map((family) => {
    const s = SPECS[family];
    const ladder = s.flatRank ? s.ids.map(() => s.flatRank as AchievementRank) : LADDERS[s.ids.length];
    const tiers = s.ids.map((key, index) => ({
      id: `${family}:${key}`,
      family,
      index,
      threshold: s.thresholds[index],
      rank: ladder[index],
      title: s.title(s.thresholds[index]),
      short: s.short(s.thresholds[index]),
    }));
    return [family, { family, name: s.name, unit: s.unit, tiers }];
  }),
) as Record<AchievementFamily, FamilyDef>;

const BY_ID = new Map(FAMILY_ORDER.flatMap((f) => FAMILIES[f].tiers.map((t) => [t.id, t] as const)));

export const TOTAL_ACHIEVEMENTS = BY_ID.size;

/** The tier behind a milestone id, or null for personal-best rows and anything retired. */
export function achievementTier(id: string): AchievementTier | null {
  return BY_ID.get(id.replace(/^stats:/, "")) ?? null;
}

/** The glyph a face wears: one per family, and one per starter since each first has its own subject. */
export type MarkKey = Exclude<AchievementFamily, "starter"> | "follow";

export function markFor(tier: Pick<AchievementTier, "family" | "id">): MarkKey {
  if (tier.family !== "starter") return tier.family;
  switch (tier.id) {
    case "starter:download":
      return "downloads";
    case "starter:listen":
      return "listen";
    case "starter:playlist":
      return "playlists";
    default:
      return "follow";
  }
}

export type FaceSize = "card" | "banner" | "emblem";

/** Emblems are too small for the arc horizon and a fine dot screen, so those ranks swap to denser textures. */
export function lookFor(rank: AchievementRank | null, size: FaceSize): AchievementLook {
  switch (rank) {
    case null:
      return "locked";
    case "starter":
      return "starter";
    case "green":
      return "uncommon";
    case "blue":
      return size === "emblem" ? "rareSmall" : "rare";
    case "purple":
      return "epic";
    case "orange":
      return size === "emblem" ? "legendaryFlutes" : "legendary";
    case "gold":
      return "mythic";
    case "crimson":
      return "molten";
    case "night":
      return "shadow";
    case "prism":
      return "prism";
  }
}
