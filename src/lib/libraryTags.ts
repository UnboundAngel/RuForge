import { extractYouTubeVideoId } from "../youtubeUrl";
import type { GameRecord } from "./gamesSettings";
import { isTagColorId, isTagIconId, type TagColorId, type TagIconId } from "./tagStyle";
import { ruleMatches } from "./tagRuleMatch";
import { pathKey as filePathKey } from "@/lib/pathKey";

export type TagKind = "plain" | "game";

export type LibraryTag = {
  id: string;
  name: string;
  kind: TagKind;
  /** Set on game tags: the `GameRecord.id` in Settings > Games. */
  gameId?: string;
} & TagLook;

/** Plain tags only; game tags show their game's own art. */
export type TagLook = {
  icon?: TagIconId;
  color?: TagColorId;
  /** The tag's videos leave the main library and live only on the tag's page. */
  hidden?: boolean;
};

/** Plain tags are stored; game tags are derived from the game library so they follow renames and deletes. */
export type PlainTag = { id: string; name: string } & TagLook;

export type TagSource = "manual" | `rule:${string}`;

export type VideoTagRef = { tagId: string; source: TagSource };

export type TagRuleField = "title" | "channel" | "description" | "site";
export type TagRuleOp = "includes" | "is";

export type TagRuleCondition = {
  field: TagRuleField;
  op: TagRuleOp;
  /** Plain text, compared case-insensitively. Never a pattern. A site rule holds a site id. */
  text: string;
};

export type TagRule = TagRuleCondition & {
  id: string;
  /** Optional second condition that must also hold. */
  and?: TagRuleCondition | null;
  /** Empty until the user picks a tag. */
  tagId: string;
  enabled: boolean;
};

export type LibraryTagsState = {
  tags: PlainTag[];
  /** List order is priority: the first matching game rule wins. */
  rules: TagRule[];
  /** Keyed by `videoKey`. */
  videos: Record<string, VideoTagRef[]>;
  /** Tags the user took off a video; rules never put them back. */
  suppressed: Record<string, string[]>;
  /** Games that already got their default rule, so deleting that rule sticks. */
  seededGames: string[];
};

export type RuleInput = {
  title: string;
  channel?: string | null;
  /** Handles and other names the channel goes by; a channel rule matches any of them. */
  channelAliases?: readonly string[];
  description?: string | null;
  /** The scanner's source tag (`youtube`, `x`, `tiktok`, `local`). */
  source?: string | null;
};

export const EMPTY_LIBRARY_TAGS: LibraryTagsState = {
  tags: [],
  rules: [],
  videos: {},
  suppressed: {},
  seededGames: [],
};

export const TAG_RULE_FIELDS: ReadonlyArray<{ id: TagRuleField; label: string }> = [
  { id: "title", label: "title" },
  { id: "channel", label: "channel" },
  { id: "description", label: "description" },
  { id: "site", label: "site" },
];

export const TAG_RULE_OPS: ReadonlyArray<{ id: TagRuleOp; label: string }> = [
  { id: "includes", label: "includes" },
  { id: "is", label: "is" },
];

const GAME_TAG_PREFIX = "game:";

export function gameTagId(gameId: string): string {
  return `${GAME_TAG_PREFIX}${gameId}`;
}

export function gameIdOfTag(tagId: string): string | null {
  return tagId.startsWith(GAME_TAG_PREFIX) ? tagId.slice(GAME_TAG_PREFIX.length) || null : null;
}

export function isGameTagId(tagId: string): boolean {
  return gameIdOfTag(tagId) != null;
}

export function newTagEntityId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Game tags first in game library order, then plain tags by name. */
export function allTags(state: Pick<LibraryTagsState, "tags">, games: readonly GameRecord[]): LibraryTag[] {
  const gameTags: LibraryTag[] = games.map((g) => ({
    id: gameTagId(g.id),
    name: g.name,
    kind: "game",
    gameId: g.id,
  }));
  const plain: LibraryTag[] = [...state.tags]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }))
    .map((t) => ({ ...t, kind: "plain" }));
  return [...gameTags, ...plain];
}

/** Keys of every video that carries a hidden tag; the main library leaves these out. */
export function hiddenVideoKeys(state: Pick<LibraryTagsState, "tags" | "videos">): Set<string> {
  const hidden = new Set(state.tags.filter((t) => t.hidden).map((t) => t.id));
  const keys = new Set<string>();
  if (!hidden.size) return keys;
  for (const [key, refs] of Object.entries(state.videos)) {
    if (refs.some((r) => hidden.has(r.tagId))) keys.add(key);
  }
  return keys;
}

/** Restyles or renames a plain tag; a rename onto another tag's name is refused. */
export function editPlainTag(
  state: LibraryTagsState,
  tagId: string,
  patch: Partial<Omit<PlainTag, "id">>,
): LibraryTagsState {
  const current = state.tags.find((t) => t.id === tagId);
  if (!current) return state;
  const name = patch.name?.trim() || current.name;
  const clash = findPlainTagByName(state, name);
  if (clash && clash.id !== tagId) return state;
  const next = cleanLook({ ...current, ...patch, name });
  return { ...state, tags: state.tags.map((t) => (t.id === tagId ? next : t)) };
}

export function cleanLook(t: PlainTag): PlainTag {
  const out: PlainTag = { id: t.id, name: t.name };
  if (isTagIconId(t.icon)) out.icon = t.icon;
  if (isTagColorId(t.color)) out.color = t.color;
  if (t.hidden === true) out.hidden = true;
  return out;
}

const YT_ID = /^[a-zA-Z0-9_-]{11}$/;

/** YouTube id when known, so a moved or renamed file keeps its tags; else the normalized path. */
export function videoKey(file: { path: string; sourceId?: string | null; sourceUrl?: string | null }): string {
  const id = file.sourceId?.trim();
  if (id && YT_ID.test(id)) return `yt:${id}`;
  const fromUrl = file.sourceUrl ? extractYouTubeVideoId(file.sourceUrl) : null;
  if (fromUrl) return `yt:${fromUrl}`;
  return `path:${filePathKey(file.path)}`;
}

/**
 * Manual tags stay as they are; rule tags are recomputed from the enabled rules in order.
 * A video holds one game tag, so a manual game tag blocks every game rule and the first
 * matching game rule blocks the rest.
 */
export function tagsAfterRules(
  state: LibraryTagsState,
  key: string,
  input: RuleInput,
  knownTagIds: ReadonlySet<string>,
): VideoTagRef[] {
  const manual = (state.videos[key] ?? []).filter((r) => r.source === "manual");
  const suppressed = new Set(state.suppressed[key] ?? []);
  const next = [...manual];
  let gameTaken = manual.some((r) => isGameTagId(r.tagId));
  for (const rule of state.rules) {
    if (!rule.enabled || !knownTagIds.has(rule.tagId) || suppressed.has(rule.tagId)) continue;
    if (next.some((r) => r.tagId === rule.tagId)) continue;
    const game = isGameTagId(rule.tagId);
    if (game && gameTaken) continue;
    if (!ruleMatches(rule, input)) continue;
    if (game) gameTaken = true;
    next.push({ tagId: rule.tagId, source: `rule:${rule.id}` });
  }
  return next;
}

function sameRefs(a: readonly VideoTagRef[], b: readonly VideoTagRef[]): boolean {
  return a.length === b.length && a.every((r, i) => r.tagId === b[i].tagId && r.source === b[i].source);
}

export type RuleTarget = { key: string; input: RuleInput };

/** Runs every rule over `targets`. `added` counts videos that gained each tag. */
export function applyRules(
  state: LibraryTagsState,
  targets: readonly RuleTarget[],
  knownTagIds: ReadonlySet<string>,
): { state: LibraryTagsState; added: Map<string, number> } {
  const added = new Map<string, number>();
  let videos: Record<string, VideoTagRef[]> | null = null;
  const seen = new Set<string>();
  for (const { key, input } of targets) {
    if (seen.has(key)) continue;
    seen.add(key);
    const before = state.videos[key] ?? [];
    const after = tagsAfterRules(state, key, input, knownTagIds);
    if (sameRefs(before, after)) continue;
    for (const ref of after) {
      if (!before.some((r) => r.tagId === ref.tagId)) added.set(ref.tagId, (added.get(ref.tagId) ?? 0) + 1);
    }
    videos ??= { ...state.videos };
    if (after.length) videos[key] = after;
    else delete videos[key];
  }
  return { state: videos ? { ...state, videos } : state, added };
}

function withoutKeyEntry(map: Record<string, string[]>, key: string, tagId: string): Record<string, string[]> {
  const list = map[key];
  if (!list?.includes(tagId)) return map;
  const next = { ...map };
  const rest = list.filter((t) => t !== tagId);
  if (rest.length) next[key] = rest;
  else delete next[key];
  return next;
}

/** Manual beats rules: the tag turns manual, and a game tag replaces any other game tag. */
export function addManualTag(state: LibraryTagsState, key: string, tagId: string): LibraryTagsState {
  const game = isGameTagId(tagId);
  const refs = (state.videos[key] ?? []).filter(
    (r) => r.tagId !== tagId && !(game && isGameTagId(r.tagId)),
  );
  return {
    ...state,
    videos: { ...state.videos, [key]: [...refs, { tagId, source: "manual" }] },
    suppressed: withoutKeyEntry(state.suppressed, key, tagId),
  };
}

/** Taking a tag off records it, so no rule adds it back to this video. */
export function removeVideoTag(state: LibraryTagsState, key: string, tagId: string): LibraryTagsState {
  const refs = state.videos[key] ?? [];
  if (!refs.some((r) => r.tagId === tagId)) return state;
  const rest = refs.filter((r) => r.tagId !== tagId);
  const videos = { ...state.videos };
  if (rest.length) videos[key] = rest;
  else delete videos[key];
  const list = state.suppressed[key] ?? [];
  return {
    ...state,
    videos,
    suppressed: list.includes(tagId) ? state.suppressed : { ...state.suppressed, [key]: [...list, tagId] },
  };
}

export function findPlainTagByName(state: Pick<LibraryTagsState, "tags">, name: string): PlainTag | null {
  const want = name.trim().toLowerCase();
  return state.tags.find((t) => t.name.trim().toLowerCase() === want) ?? null;
}

export function createPlainTag(
  state: LibraryTagsState,
  name: string,
  makeId: () => string = () => newTagEntityId("tag"),
  look: TagLook = {},
): { state: LibraryTagsState; tag: PlainTag | null } {
  const clean = name.trim().replace(/\s+/g, " ");
  if (!clean) return { state, tag: null };
  const existing = findPlainTagByName(state, clean);
  if (existing) return { state, tag: existing };
  const tag = cleanLook({ ...look, id: makeId(), name: clean });
  return { state: { ...state, tags: [...state.tags, tag] }, tag };
}

export function defaultGameRule(game: GameRecord, makeId: () => string): TagRule {
  return {
    id: makeId(),
    field: "title",
    op: "includes",
    text: game.name,
    tagId: gameTagId(game.id),
    enabled: true,
  };
}

/** Same map back when nothing was dropped; keys left empty go. */
function filterLists<T>(map: Record<string, T[]>, keep: (item: T) => boolean): Record<string, T[]> {
  let out = map;
  for (const [key, list] of Object.entries(map)) {
    const kept = list.filter(keep);
    if (kept.length === list.length) continue;
    if (out === map) out = { ...map };
    if (kept.length) out[key] = kept;
    else delete out[key];
  }
  return out;
}

/** Rules, video tags and suppressions of tags `live` rejects. Unchanged parts keep their identity. */
function dropTagRefs(
  state: LibraryTagsState,
  live: (tagId: string) => boolean,
): Pick<LibraryTagsState, "rules" | "videos" | "suppressed"> {
  const rules = state.rules.filter((r) => live(r.tagId));
  return {
    rules: rules.length === state.rules.length ? state.rules : rules,
    videos: filterLists(state.videos, (r) => live(r.tagId)),
    suppressed: filterLists(state.suppressed, live),
  };
}

/** Removes a plain tag and everything that points at it; videos stay. Game tags belong to Games. */
export function deletePlainTag(state: LibraryTagsState, tagId: string): LibraryTagsState {
  if (!state.tags.some((t) => t.id === tagId)) return state;
  return { ...state, tags: state.tags.filter((t) => t.id !== tagId), ...dropTagRefs(state, (id) => id !== tagId) };
}

/**
 * Drops everything that points at a deleted game and gives each new game its default rule once.
 * Returns the seeded rules so the caller can run them over the library.
 */
export function reconcileGames(
  state: LibraryTagsState,
  games: readonly GameRecord[],
  makeId: () => string = () => newTagEntityId("rule"),
): { state: LibraryTagsState; seeded: TagRule[] } {
  const ids = new Set(games.map((g) => g.id));
  const { rules: keptRules, videos, suppressed } = dropTagRefs(state, (tagId) => {
    const gameId = gameIdOfTag(tagId);
    return gameId == null || ids.has(gameId);
  });
  let changed = keptRules !== state.rules || videos !== state.videos || suppressed !== state.suppressed;

  const seededGames = state.seededGames.filter((id) => ids.has(id));
  if (seededGames.length !== state.seededGames.length) changed = true;
  const seeded: TagRule[] = [];
  for (const game of games) {
    if (seededGames.includes(game.id)) continue;
    seeded.push(defaultGameRule(game, makeId));
    seededGames.push(game.id);
    changed = true;
  }

  if (!changed) return { state, seeded };
  return {
    state: { ...state, rules: [...keptRules, ...seeded], videos, suppressed, seededGames },
    seeded,
  };
}

export function moveRule(rules: readonly TagRule[], orderedIds: readonly string[]): TagRule[] {
  const byId = new Map(rules.map((r) => [r.id, r]));
  const ordered = orderedIds.map((id) => byId.get(id)).filter((r): r is TagRule => r != null);
  const rest = rules.filter((r) => !orderedIds.includes(r.id));
  return [...ordered, ...rest];
}

/** Game tag first, then plain tags in the order they were added. */
export function orderVideoTags(refs: readonly VideoTagRef[]): VideoTagRef[] {
  const game = refs.filter((r) => isGameTagId(r.tagId));
  return [...game, ...refs.filter((r) => !isGameTagId(r.tagId))];
}

export function tagCountLabel(count: number, tagName: string): string {
  if (count === 0) return `No videos matched ${tagName}`;
  return `Tagged ${count} video${count === 1 ? "" : "s"} ${tagName}`;
}

/** 2 added site rules and "and" conditions. */
export const LIBRARY_TAGS_FILE_VERSION = 2;

export type LibraryTagsSnapshot = { version: number; savedAt: number; state: LibraryTagsState };

export function serializeLibraryTags(state: LibraryTagsState, savedAt: number): string {
  const snap: LibraryTagsSnapshot = { version: LIBRARY_TAGS_FILE_VERSION, savedAt, state };
  return JSON.stringify(snap);
}

/** Whichever copy was saved last wins whole, so a removal that reached only one copy is not undone. */
export function pickNewerSnapshot(
  local: LibraryTagsSnapshot | null,
  file: LibraryTagsSnapshot | null,
): { snapshot: LibraryTagsSnapshot | null; source: "local" | "file" | "none" } {
  if (!local && !file) return { snapshot: null, source: "none" };
  if (!file) return { snapshot: local, source: "local" };
  if (!local || file.savedAt > local.savedAt) return { snapshot: file, source: "file" };
  return { snapshot: local, source: "local" };
}
