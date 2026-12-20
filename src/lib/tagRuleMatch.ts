import type { RuleInput, TagRuleCondition, TagRuleField, TagRuleOp } from "./libraryTags";

export type TagRuleSite = "youtube" | "x" | "tiktok" | "instagram" | "reddit" | "twitch" | "soundcloud" | "local";

export const TAG_RULE_SITES: ReadonlyArray<{ id: TagRuleSite; label: string }> = [
  { id: "youtube", label: "YouTube" },
  { id: "x", label: "X" },
  { id: "tiktok", label: "TikTok" },
  { id: "instagram", label: "Instagram" },
  { id: "reddit", label: "Reddit" },
  { id: "twitch", label: "Twitch" },
  { id: "soundcloud", label: "SoundCloud" },
  { id: "local", label: "Local files" },
];

const SITE_IDS = new Set<string>(TAG_RULE_SITES.map((s) => s.id));

export function isTagRuleSite(v: unknown): v is TagRuleSite {
  return typeof v === "string" && SITE_IDS.has(v);
}

/** Extractor keys come in families (`twitchvod`, `soundcloudplaylist`), so match on the prefix. */
const SITE_PREFIXES: ReadonlyArray<[string, TagRuleSite]> = [
  ["youtube", "youtube"],
  ["twitter", "x"],
  ["tiktok", "tiktok"],
  ["instagram", "instagram"],
  ["reddit", "reddit"],
  ["twitch", "twitch"],
  ["soundcloud", "soundcloud"],
];

/** The site a file's stored `source` tag points at, or null when it is none of the menu's sites. */
export function siteOfSource(source: string | null | undefined): TagRuleSite | null {
  const key = source?.trim().toLowerCase();
  if (!key) return null;
  if (key === "x") return "x";
  if (key === "local") return "local";
  return SITE_PREFIXES.find(([prefix]) => key.startsWith(prefix))?.[1] ?? null;
}

const HOST_SITES: ReadonlyArray<[string, string]> = [
  ["music.youtube.com", "youtube_music"],
  ["youtube.com", "youtube"],
  ["youtu.be", "youtube"],
  ["youtube-nocookie.com", "youtube"],
  ["x.com", "x"],
  ["twitter.com", "x"],
  ["tiktok.com", "tiktok"],
  ["instagram.com", "instagram"],
  ["reddit.com", "reddit"],
  ["redd.it", "reddit"],
  ["twitch.tv", "twitch"],
  ["soundcloud.com", "soundcloud"],
];

/**
 * Source tag for a link, in the scanner's vocabulary, so a finished download can carry its site
 * before the library rescan reads the sidecar.
 */
export function sourceFromUrl(url: string | null | undefined): string | null {
  let host: string;
  try {
    host = new URL(url?.trim() ?? "").hostname.toLowerCase();
  } catch {
    return null;
  }
  const hit = HOST_SITES.find(([h]) => host === h || host.endsWith(`.${h}`));
  return hit?.[1] ?? null;
}

/** A tag named after a site ("TikTok", "Twitter") starts with a site rule instead of a title one. */
export function siteForTagName(name: string): TagRuleSite | null {
  const key = name.trim().toLowerCase();
  if (key === "twitter") return "x";
  return TAG_RULE_SITES.find((s) => s.label.toLowerCase() === key || s.id === key)?.id ?? null;
}

function dropAt(s: string): string {
  return s.trim().replace(/^@/, "").toLowerCase();
}

function textMatches(op: TagRuleOp, hay: string, needle: string): boolean {
  return op === "is" ? hay === needle : hay.includes(needle);
}

/** Channel names plus every handle the creator goes by; TikTok and Instagram swap which is which. */
function channelHaystacks(input: RuleInput): string[] {
  return [input.channel, ...(input.channelAliases ?? [])]
    .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
    .map(dropAt);
}

function conditionMatches(cond: TagRuleCondition, input: RuleInput): boolean {
  if (cond.field === "site") return isTagRuleSite(cond.text) && siteOfSource(input.source) === cond.text;
  const needle = cond.field === "channel" ? dropAt(cond.text) : cond.text.trim().toLowerCase();
  if (!needle) return false;
  if (cond.field === "channel") return channelHaystacks(input).some((hay) => textMatches(cond.op, hay, needle));
  const raw = input[cond.field];
  if (typeof raw !== "string") return false;
  return textMatches(cond.op, raw.trim().toLowerCase(), needle);
}

/** Both halves must hold; separate rules are what make "or". */
export function ruleMatches(rule: TagRuleCondition & { and?: TagRuleCondition | null }, input: RuleInput): boolean {
  if (!conditionMatches(rule, input)) return false;
  return rule.and ? conditionMatches(rule.and, input) : true;
}

/** A condition with nothing to match on yet; the rule then waits instead of tagging nothing. */
export function conditionReady(cond: TagRuleCondition): boolean {
  return cond.field === "site" ? isTagRuleSite(cond.text) : cond.text.trim().length > 0;
}

const FIELDS = new Set<TagRuleField>(["title", "channel", "description", "site"]);
const OPS = new Set<TagRuleOp>(["includes", "is"]);

/** `null` for a field this build does not know, so the loader never rewrites it into a title rule. */
export function normalizeCondition(raw: unknown): TagRuleCondition | null {
  if (typeof raw !== "object" || raw === null) return null;
  const c = raw as Partial<TagRuleCondition>;
  const field = c.field ?? "title";
  if (!FIELDS.has(field)) return null;
  const text = typeof c.text === "string" ? c.text : "";
  if (field === "site") return { field, op: "is", text };
  return { field, op: OPS.has(c.op as TagRuleOp) ? (c.op as TagRuleOp) : "includes", text };
}
