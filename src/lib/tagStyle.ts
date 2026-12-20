/** Swatch ids are stored, not hex values, so a palette retune reaches every saved tag. */
export const TAG_COLORS = [
  { id: "accent", label: "Accent", value: "var(--accent)" },
  { id: "red", label: "Red", value: "#f87171" },
  { id: "orange", label: "Orange", value: "#fb923c" },
  { id: "amber", label: "Amber", value: "#fbbf24" },
  { id: "lime", label: "Lime", value: "#a3e635" },
  { id: "green", label: "Green", value: "#4ade80" },
  { id: "teal", label: "Teal", value: "#2dd4bf" },
  { id: "sky", label: "Sky", value: "#38bdf8" },
  { id: "indigo", label: "Indigo", value: "#818cf8" },
  { id: "violet", label: "Violet", value: "#c084fc" },
  { id: "pink", label: "Pink", value: "#f472b6" },
  { id: "stone", label: "Stone", value: "#a8a29e" },
] as const;

export type TagColorId = (typeof TAG_COLORS)[number]["id"];

/** Curated Lucide names with search words; the picker maps them to components. */
const TAG_ICON_IDS = [
  "hash", "star", "heart", "bookmark", "flame", "zap", "sparkles", "crown", "trophy", "flag",
  "music", "mic", "headphones", "guitar", "radio", "film", "clapperboard", "tv", "camera", "video",
  "gamepad", "sword", "swords", "shield", "skull", "ghost", "rocket", "bot", "cpu", "code",
  "book", "graduation", "lightbulb", "brain", "flask", "atom", "globe", "map", "plane", "car",
  "mountain", "tree", "leaf", "flower", "sun", "moon", "cloud", "snowflake", "waves", "fish",
  "cat", "dog", "bird", "paw", "utensils", "coffee", "pizza", "dumbbell", "bike", "ball",
  "palette", "brush", "pen", "scissors", "shirt", "gem", "gift", "party", "smile", "laugh",
  "message", "newspaper", "briefcase", "dollar", "chart", "wrench", "hammer", "home", "baby", "users",
  "youtube", "twitch", "twitter", "kick", "tiktok", "instagram", "reddit", "discord", "bluesky", "threads",
  "facebook", "tumblr", "pinterest", "patreon", "spotify", "soundcloud", "netflix", "crunchyroll", "vimeo", "steam",
  "roblox", "playstation", "github", "figma", "chrome", "apple", "popcorn", "joystick", "dice", "puzzle", "castle", "drama",
  "podcast", "target", "pickaxe", "tent", "piano", "drum", "disc", "keyboard", "laptop", "smartphone",
  "ticket", "medal", "hourglass", "axe", "anchor", "wand",
] as const;

export type TagIconId = (typeof TAG_ICON_IDS)[number];

const COLOR_IDS = new Set<string>(TAG_COLORS.map((c) => c.id));
const ICON_IDS = new Set<string>(TAG_ICON_IDS);

export function isTagColorId(v: unknown): v is TagColorId {
  return typeof v === "string" && COLOR_IDS.has(v);
}

export function isTagIconId(v: unknown): v is TagIconId {
  return typeof v === "string" && ICON_IDS.has(v);
}

/** Leaving the color unset is the "No color" swatch: app icons keep their own look, the rest go neutral. */
export function tagColorValue(id: TagColorId | undefined): string | undefined {
  return id ? TAG_COLORS.find((c) => c.id === id)?.value : undefined;
}
