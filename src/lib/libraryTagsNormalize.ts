import {
  LIBRARY_TAGS_FILE_VERSION,
  type LibraryTagsSnapshot,
  type LibraryTagsState,
  type PlainTag,
  type TagRule,
  type TagSource,
  type VideoTagRef,
  EMPTY_LIBRARY_TAGS,
  cleanLook,
  isGameTagId,
} from "./libraryTags";
import { normalizeCondition } from "./tagRuleMatch";

function str(v: unknown): string | null {
  return typeof v === "string" ? v : null;
}

function normalizeRefs(raw: unknown): VideoTagRef[] {
  if (!Array.isArray(raw)) return [];
  const out: VideoTagRef[] = [];
  let game = false;
  for (const r of raw) {
    const tagId = str((r as VideoTagRef)?.tagId);
    const source = str((r as VideoTagRef)?.source);
    if (!tagId || !source || (source !== "manual" && !source.startsWith("rule:"))) continue;
    if (out.some((x) => x.tagId === tagId)) continue;
    if (isGameTagId(tagId)) {
      if (game) continue;
      game = true;
    }
    out.push({ tagId, source: source as TagSource });
  }
  return out;
}

function normalizeTags(raw: unknown): PlainTag[] {
  const tags: PlainTag[] = [];
  for (const t of Array.isArray(raw) ? raw : []) {
    const id = str((t as PlainTag)?.id);
    const name = str((t as PlainTag)?.name)?.trim();
    if (id && name && !isGameTagId(id) && !tags.some((x) => x.id === id)) tags.push(cleanLook({ ...(t as PlainTag), id, name }));
  }
  return tags;
}

/** Null for a rule this version cannot read; keeping it as a title rule would tag the wrong videos. */
function normalizeRule(rule: Partial<TagRule>, id: string): TagRule | null {
  const cond = normalizeCondition(rule);
  if (!cond) return null;
  if (rule.and == null) return { id, ...cond, tagId: str(rule.tagId) ?? "", enabled: rule.enabled !== false };
  const and = normalizeCondition(rule.and);
  if (!and) return null;
  return { id, ...cond, and, tagId: str(rule.tagId) ?? "", enabled: rule.enabled !== false };
}

function normalizeRules(raw: unknown): TagRule[] {
  const rules: TagRule[] = [];
  for (const x of Array.isArray(raw) ? raw : []) {
    const id = str((x as Partial<TagRule>)?.id);
    if (!id || rules.some((y) => y.id === id)) continue;
    const rule = normalizeRule(x as Partial<TagRule>, id);
    if (rule) rules.push(rule);
  }
  return rules;
}

const uniqueStrings = (list: unknown[]): string[] =>
  [...new Set(list.filter((t): t is string => typeof t === "string" && t.length > 0))];

/** Keeps the keys whose cleaned value is non-empty. */
function normalizeRecord<T>(raw: unknown, clean: (v: unknown) => T[]): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const kept = clean(value);
    if (kept.length) out[key] = kept;
  }
  return out;
}

export function normalizeLibraryTags(raw: unknown): LibraryTagsState {
  if (typeof raw !== "object" || raw === null) return EMPTY_LIBRARY_TAGS;
  const r = raw as Partial<Record<keyof LibraryTagsState, unknown>>;
  return {
    tags: normalizeTags(r.tags),
    rules: normalizeRules(r.rules),
    videos: normalizeRecord(r.videos, normalizeRefs),
    suppressed: normalizeRecord(r.suppressed, (list) => (Array.isArray(list) ? uniqueStrings(list) : [])),
    seededGames: Array.isArray(r.seededGames) ? uniqueStrings(r.seededGames) : [],
  };
}

/** `null` when the text is not a snapshot (bad JSON or wrong shape). */
export function parseLibraryTagsSnapshot(raw: string | null | undefined): LibraryTagsSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<LibraryTagsSnapshot> | null;
    if (!parsed || typeof parsed !== "object" || typeof parsed.state !== "object") return null;
    const savedAt = typeof parsed.savedAt === "number" && Number.isFinite(parsed.savedAt) ? parsed.savedAt : 0;
    return {
      version: typeof parsed.version === "number" ? parsed.version : LIBRARY_TAGS_FILE_VERSION,
      savedAt,
      state: normalizeLibraryTags(parsed.state),
    };
  } catch {
    return null;
  }
}
