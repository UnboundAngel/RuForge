import type { ComponentType, CSSProperties } from "react";
import {
  Anchor, Atom, Axe, Baby, Bike, Bird, BookOpen, Bookmark, Bot, Brain, Briefcase, Brush, Camera, Car, Castle,
  Cat, ChartLine, Clapperboard, Cloud, Code, Coffee, Cpu, Crown, Dices, Disc3, DollarSign, Dog, Drama,
  Drum, Dumbbell, Film, Fish, Flag, Flame, FlaskConical, Flower2, Gamepad2, Gem, Ghost,
  Gift, Globe, GraduationCap, Guitar, Hammer, Hash, Headphones, Heart, Hourglass, House,
  Joystick, Keyboard, Laptop, Laugh, Leaf, Lightbulb, Map, Medal, MessageCircle, Mic, Moon, Mountain,
  Music, Newspaper, Palette, PartyPopper, PawPrint, PenLine, Piano, Pickaxe, Pizza, Plane, Podcast, Popcorn, Puzzle,
  Radio, Rocket, Scissors, Shield, Shirt, Skull, Smartphone, Smile, Snowflake, Sparkles, Star, Sun, Sword,
  Swords, Target, Tent, Ticket, TreePine, Trophy, Tv, Users, Utensils, Video, Volleyball, Wand,
  Waves, Wrench, Zap,
} from "lucide-react";
import { tagColorValue, type TagColorId, type TagIconId } from "@/lib/tagStyle";
import { brandColor, brandGlyph } from "./tagBrands";

type TagIconProps = { size?: number; strokeWidth?: number; className?: string; style?: CSSProperties };
type TagIconComponent = ComponentType<TagIconProps>;

/** Component plus extra words a search should hit, so "anime" or "food" finds something. */
export const TAG_ICONS: Record<TagIconId, readonly [TagIconComponent, string]> = {
  youtube: [brandGlyph("youtube"), "yt video channel"],
  twitch: [brandGlyph("twitch"), "stream live vod"],
  twitter: [brandGlyph("twitter"), "x tweet"],
  kick: [brandGlyph("kick"), "stream live"],
  tiktok: [brandGlyph("tiktok"), "tok short clips"],
  instagram: [brandGlyph("instagram"), "insta reels photo"],
  reddit: [brandGlyph("reddit"), "subreddit forum thread"],
  discord: [brandGlyph("discord"), "server chat voice"],
  bluesky: [brandGlyph("bluesky"), "bsky social"],
  threads: [brandGlyph("threads"), "meta social"],
  facebook: [brandGlyph("facebook"), "fb meta"],
  tumblr: [brandGlyph("tumblr"), "blog fandom"],
  pinterest: [brandGlyph("pinterest"), "pins inspo"],
  patreon: [brandGlyph("patreon"), "support creator members"],
  spotify: [brandGlyph("spotify"), "music playlist podcast"],
  soundcloud: [brandGlyph("soundcloud"), "music beats mix"],
  netflix: [brandGlyph("netflix"), "movie series show"],
  crunchyroll: [brandGlyph("crunchyroll"), "anime"],
  vimeo: [brandGlyph("vimeo"), "film short"],
  steam: [brandGlyph("steam"), "pc game valve"],
  roblox: [brandGlyph("roblox"), "game obby"],
  playstation: [brandGlyph("playstation"), "ps5 ps4 sony console game"],
  github: [brandGlyph("github"), "git code repo"],
  figma: [brandGlyph("figma"), "design ui"],
  chrome: [brandGlyph("chrome"), "browser web google"],
  apple: [brandGlyph("apple"), "mac iphone ios"],
  hash: [Hash, "tag number default"],
  star: [Star, "favorite best"],
  heart: [Heart, "love like favorite"],
  bookmark: [Bookmark, "save later"],
  flame: [Flame, "fire hot trending"],
  zap: [Zap, "fast lightning energy"],
  sparkles: [Sparkles, "magic new shiny anime"],
  crown: [Crown, "king best royal"],
  trophy: [Trophy, "win award esports"],
  medal: [Medal, "award winner ranked"],
  flag: [Flag, "mark country"],
  film: [Film, "movie cinema"],
  clapperboard: [Clapperboard, "movie trailer scene"],
  popcorn: [Popcorn, "movie night watch"],
  tv: [Tv, "show series episode anime"],
  drama: [Drama, "theater acting skit"],
  ticket: [Ticket, "event concert show"],
  camera: [Camera, "photo vlog"],
  video: [Video, "clip record"],
  music: [Music, "song audio"],
  mic: [Mic, "voice singing talk"],
  podcast: [Podcast, "show talk interview"],
  headphones: [Headphones, "listen audio asmr"],
  guitar: [Guitar, "band rock instrument"],
  piano: [Piano, "keys instrument classical"],
  drum: [Drum, "beat percussion"],
  disc: [Disc3, "album vinyl record"],
  radio: [Radio, "broadcast live stream"],
  gamepad: [Gamepad2, "game gaming play console"],
  joystick: [Joystick, "arcade retro game"],
  keyboard: [Keyboard, "pc setup typing"],
  dice: [Dices, "board game tabletop dnd"],
  puzzle: [Puzzle, "puzzle game"],
  sword: [Sword, "fight rpg fantasy"],
  swords: [Swords, "battle pvp fight"],
  axe: [Axe, "survival viking"],
  pickaxe: [Pickaxe, "mining minecraft craft"],
  castle: [Castle, "medieval fantasy"],
  target: [Target, "fps aim shooter"],
  shield: [Shield, "defense security"],
  skull: [Skull, "horror death spooky"],
  ghost: [Ghost, "horror spooky scary"],
  wand: [Wand, "magic spell wizard"],
  rocket: [Rocket, "space launch"],
  bot: [Bot, "ai robot"],
  cpu: [Cpu, "tech hardware pc"],
  laptop: [Laptop, "computer tech"],
  smartphone: [Smartphone, "phone mobile"],
  code: [Code, "programming dev tutorial"],
  book: [BookOpen, "read study lore"],
  graduation: [GraduationCap, "school learn education course"],
  lightbulb: [Lightbulb, "idea tips"],
  brain: [Brain, "mind psychology smart"],
  flask: [FlaskConical, "science experiment"],
  atom: [Atom, "physics science"],
  hourglass: [Hourglass, "history time"],
  newspaper: [Newspaper, "news article"],
  message: [MessageCircle, "chat talk commentary"],
  briefcase: [Briefcase, "work business"],
  dollar: [DollarSign, "money finance"],
  chart: [ChartLine, "stats data stocks"],
  globe: [Globe, "world travel news"],
  map: [Map, "travel guide location"],
  plane: [Plane, "travel flight trip"],
  car: [Car, "auto drive racing"],
  anchor: [Anchor, "boat sea sailing"],
  tent: [Tent, "camping outdoors"],
  mountain: [Mountain, "outdoors hiking nature"],
  tree: [TreePine, "nature forest"],
  leaf: [Leaf, "nature plant eco"],
  flower: [Flower2, "garden spring"],
  sun: [Sun, "summer day"],
  moon: [Moon, "night sleep chill"],
  cloud: [Cloud, "weather sky"],
  snowflake: [Snowflake, "winter christmas"],
  waves: [Waves, "ocean sea surf"],
  fish: [Fish, "fishing ocean"],
  cat: [Cat, "pet animal"],
  dog: [Dog, "pet animal"],
  bird: [Bird, "animal nature"],
  paw: [PawPrint, "pet animal"],
  utensils: [Utensils, "food cooking recipe"],
  coffee: [Coffee, "cafe drink morning"],
  pizza: [Pizza, "food snack"],
  dumbbell: [Dumbbell, "gym fitness workout"],
  bike: [Bike, "cycling sport"],
  ball: [Volleyball, "sport ball"],
  palette: [Palette, "art color design"],
  brush: [Brush, "paint art"],
  pen: [PenLine, "write draw notes"],
  scissors: [Scissors, "craft cut diy"],
  shirt: [Shirt, "fashion clothes style"],
  gem: [Gem, "rare treasure"],
  gift: [Gift, "present holiday"],
  party: [PartyPopper, "celebrate fun"],
  smile: [Smile, "happy fun"],
  laugh: [Laugh, "funny comedy meme"],
  wrench: [Wrench, "fix repair tools"],
  hammer: [Hammer, "build diy"],
  home: [House, "house home"],
  baby: [Baby, "kids family"],
  users: [Users, "people friends group"],
};

/** The picker's shelves, in the order people reach for them: where a video came from first. */
export const TAG_ICON_GROUPS: readonly { label: string; ids: readonly TagIconId[] }[] = [
  {
    label: "Apps",
    ids: [
      "youtube", "twitch", "kick", "tiktok", "twitter", "instagram", "reddit", "discord", "bluesky",
      "threads", "facebook", "tumblr", "pinterest", "patreon", "spotify", "soundcloud", "netflix", "crunchyroll",
      "vimeo", "steam", "roblox", "playstation", "github", "figma", "chrome", "apple",
    ],
  },
  {
    label: "Marks",
    ids: ["hash", "star", "heart", "bookmark", "flame", "zap", "sparkles", "crown", "trophy", "medal", "flag", "gem"],
  },
  {
    label: "Watch and listen",
    ids: ["film", "clapperboard", "popcorn", "tv", "drama", "ticket", "camera", "video", "music", "mic", "podcast", "headphones", "guitar", "piano", "drum", "disc", "radio"],
  },
  {
    label: "Games",
    ids: ["gamepad", "joystick", "keyboard", "dice", "puzzle", "sword", "swords", "axe", "pickaxe", "castle", "target", "shield", "skull", "ghost", "wand"],
  },
  {
    label: "Learn and tech",
    ids: ["rocket", "bot", "cpu", "laptop", "smartphone", "code", "book", "graduation", "lightbulb", "brain", "flask", "atom", "hourglass", "newspaper", "message", "briefcase", "dollar", "chart"],
  },
  {
    label: "Outside",
    ids: ["globe", "map", "plane", "car", "anchor", "tent", "mountain", "tree", "leaf", "flower", "sun", "moon", "cloud", "snowflake", "waves", "fish", "cat", "dog", "bird", "paw"],
  },
  {
    label: "Life",
    ids: ["utensils", "coffee", "pizza", "dumbbell", "bike", "ball", "palette", "brush", "pen", "scissors", "shirt", "gift", "party", "smile", "laugh", "wrench", "hammer", "home", "baby", "users"],
  },
];

export function tagIconComponent(id: TagIconId | undefined): TagIconComponent {
  return TAG_ICONS[id ?? "hash"][0];
}

/** A picked color wins; with none, an app icon shows in its own color and anything else stays neutral. */
export function tagGlyphColor(icon: TagIconId | undefined, color: TagColorId | undefined): string | undefined {
  return tagColorValue(color) ?? brandColor(icon);
}

function nameWords(name: string): string[] {
  return name.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1);
}

function iconMatchesWords(id: TagIconId, words: string[]): boolean {
  const hay = `${id} ${TAG_ICONS[id][1]}`.split(" ");
  return words.some((w) => hay.some((k) => k === w || (w.length > 3 && k.startsWith(w))));
}

/** Icons whose words match the tag's name, best first, for the picker's first shelf. */
export function suggestTagIcons(name: string, limit = 7): TagIconId[] {
  const words = nameWords(name);
  if (!words.length) return [];
  return (Object.keys(TAG_ICONS) as TagIconId[]).filter((id) => iconMatchesWords(id, words)).slice(0, limit);
}

/** Best icon for a fresh name, so a new tag looks like itself before anyone opens the picker. */
export function guessTagIcon(name: string): TagIconId | undefined {
  return suggestTagIcons(name, 1)[0];
}

export function searchTagIcons(query: string): TagIconId[] {
  const q = query.trim().toLowerCase();
  const all = Object.keys(TAG_ICONS) as TagIconId[];
  if (!q) return all;
  return all.filter((id) => id.includes(q) || TAG_ICONS[id][1].includes(q));
}
