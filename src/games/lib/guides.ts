import type { GameRecord } from "./games";

export type GuideOpenMode = "glance" | "browser";

export type GuideResource = {
  url: string;
  name: string;
  line: string;
  open: GuideOpenMode;
  credit?: string;
};

export type GuideSection = { title: string; resources: GuideResource[] };

export type GameGuides = { slug: string; name: string; sections: GuideSection[] };

/** The data repo calls the Microsoft Store product id `msStoreId`; GameRecord calls it `xboxProductId`. */
export type GuidesIndexEntry = {
  slug: string;
  name: string;
  steamAppId?: number;
  msStoreId?: string;
  aliases?: string[];
};

export type GuidesIndex = { games: GuidesIndexEntry[] };

/** What `guides_index` / `guides_game` return. */
export type GuidesFetch<T> = { data: T; offline: boolean; refreshing: boolean; fetchedAt: number };

export const GUIDES_REFRESHED_EVENT = "guides-refreshed";

/** Mirrors the Worker's `LIMITS` (infra/guides/worker/src/validate.ts). */
export const GUIDE_LIMITS = {
  url: 2048,
  name: 80,
  line: 160,
  section: 48,
  credit: 48,
  gameName: 100,
  slug: 64,
} as const;

/** Same steps as the Worker's `slugify`, so a new game lands on the slug the app will look up. */
export function guideSlug(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/['\p{Pi}\p{Pf}]/gu, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, GUIDE_LIMITS.slug)
    .replace(/-+$/, "");
}

type MatchableGame = Pick<GameRecord, "name" | "steamAppId" | "xboxProductId">;

/**
 * Steam id, then Microsoft Store id, then the slug of the name: the order the Worker resolves
 * submissions in. Aliases come last so a game whose own slug exists never lands on another entry.
 */
export function matchGuidesGame(game: MatchableGame, index: readonly GuidesIndexEntry[]): GuidesIndexEntry | null {
  if (game.steamAppId != null) {
    const hit = index.find((g) => g.steamAppId === game.steamAppId);
    if (hit) return hit;
  }
  const ms = game.xboxProductId?.toUpperCase();
  if (ms) {
    const hit = index.find((g) => g.msStoreId?.toUpperCase() === ms);
    if (hit) return hit;
  }
  const slug = guideSlug(game.name);
  if (!slug) return null;
  return (
    index.find((g) => g.slug === slug) ??
    index.find((g) => g.aliases?.some((alias) => guideSlug(alias) === slug)) ??
    null
  );
}

export type SuggestDraft = {
  section: string;
  url: string;
  name: string;
  line: string;
  open: GuideOpenMode;
  credit: string;
};

export type SuggestField = "section" | "url" | "name" | "line" | "credit";

/** Mirrors the Worker's `CONTROL_RE`; format characters (bidi, zero-width) are refused there too. */
const CONTROL_RE = /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u;
/** Mirrors `public_host` in src-tauri/src/webview_trust.rs and the Worker's list. */
const LOCAL_SUFFIXES = [".localhost", ".local", ".internal", ".lan", ".home", ".test", ".home.arpa", ".localdomain"];

export function tidy(s: string): string {
  return s.trim().replace(/\s+/g, " ");
}

function isPrivateHost(raw: string): boolean {
  const host = raw.toLowerCase().replace(/\.+$/, "");
  if (!host || host === "localhost" || LOCAL_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.startsWith("[")) return true;
  return !host.includes(".");
}

/** A bare `example.com/page` gets https in front; anything that is not then a public https url is null. */
export function normalizeGuideUrl(raw: string): string | null {
  const t = raw.trim();
  if (!t || t.length > GUIDE_LIMITS.url || CONTROL_RE.test(t)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`;
  let u: URL;
  try {
    u = new URL(withScheme);
  } catch {
    return null;
  }
  if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
  if (isPrivateHost(u.hostname)) return null;
  u.hostname = u.hostname.replace(/\.+$/, "");
  return u.toString();
}

function textProblem(v: string, max: number, label: string): string | null {
  const t = tidy(v);
  if (!t) return `Add ${label}.`;
  if (t.length > max) return `Keep it under ${max} characters.`;
  if (CONTROL_RE.test(t)) return "Remove the special characters.";
  return null;
}

/** Field problems in the order the form shows them; empty when the draft can be sent. */
export function validateSuggestion(d: SuggestDraft): Partial<Record<SuggestField, string>> {
  const out: Partial<Record<SuggestField, string>> = {};
  const section = textProblem(d.section, GUIDE_LIMITS.section, "a section");
  if (section) out.section = section;
  if (!d.url.trim()) out.url = "Add a link.";
  else if (!normalizeGuideUrl(d.url)) out.url = "Use a public https link.";
  const name = textProblem(d.name, GUIDE_LIMITS.name, "a name");
  if (name) out.name = name;
  const line = textProblem(d.line, GUIDE_LIMITS.line, "one line about it");
  if (line) out.line = line;
  if (tidy(d.credit)) {
    const credit = textProblem(d.credit, GUIDE_LIMITS.credit, "a name");
    if (credit) out.credit = credit;
  }
  return out;
}

export type SubmitResult =
  | { ok: true; pr: string; slug: string }
  | { ok: false; error: string; field?: string };

/** Short plain text for a failed submit, keyed by the Worker's error codes. */
export function submitErrorText(error: string, field?: string): string {
  switch (error) {
    case "rate_limited":
      return "Too many suggestions from this connection. Try again in an hour.";
    case "duplicate":
      return "That link is already listed for this game, or waiting for review.";
    case "unreachable":
      return "That link did not load. Check it opens in your browser.";
    case "upstream":
      return "The review queue is down right now. Try again later.";
    case "network":
      return "Could not reach ruforge.app. Check your connection.";
    case "invalid":
      return field && field in FIELD_TEXT ? FIELD_TEXT[field]! : "Something in the form was not accepted.";
    default:
      return "Something went wrong. Try again later.";
  }
}

const FIELD_TEXT: Record<string, string> = {
  game: "This game could not be matched. Try again later.",
  section: "The section name was not accepted.",
  url: "The link was not accepted. Use a public https link.",
  name: "The name was not accepted.",
  line: "The description was not accepted.",
  open: "Pick how it opens.",
  credit: "The credit was not accepted.",
  body: "Something in the form was not accepted.",
};

export function guideHost(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** What `guides_site_preview` read from a page head. */
export type SitePreview = { title?: string; siteName?: string; description?: string };

const TITLE_SPLIT = /\s+[|\-–—:·•]\s+/;

function clip(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 3);
  const sentence = cut.lastIndexOf(". ");
  if (sentence >= max * 0.45) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.5 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}...`;
}

/** Name and one line for the suggest form, from a page head. Titles lose the site-name half. */
export function draftFromPreview(p: SitePreview): { name: string; line: string } {
  const site = tidy(p.siteName ?? "");
  const parts = tidy(p.title ?? "")
    .split(TITLE_SPLIT)
    .map(tidy)
    .filter(Boolean);
  const own = parts.filter((s) => s.toLowerCase() !== site.toLowerCase());
  let name = own[0] ?? site;
  if (name.length > GUIDE_LIMITS.name) name = site && site.length <= GUIDE_LIMITS.name ? site : clip(name, GUIDE_LIMITS.name);
  return { name, line: clip(tidy(p.description ?? ""), GUIDE_LIMITS.line) };
}
