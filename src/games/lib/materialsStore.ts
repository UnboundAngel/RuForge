import { extractYouTubeVideoId } from "@/youtubeUrl";
import type { MaterialItem } from "./materials";
import { pathKey as filePathKey } from "@/lib/pathKey";

export const MATERIALS_LS_KEY = "ruforge-materials-checklist";

export type MaterialsEntry = {
  items: MaterialItem[];
  edited: boolean;
  /** LIFO ids for untick; not part of the public parse shape. */
  tickStack?: string[];
};

export type MaterialsMap = Record<string, MaterialsEntry>;

function pathHash(path: string): string {
  let h = 5381;
  const normalized = filePathKey(path);
  for (let i = 0; i < normalized.length; i++) h = ((h << 5) + h + normalized.charCodeAt(i)) | 0;
  return (h >>> 0).toString(16);
}

/** Prefer yt-dlp sourceId, else id from sourceUrl, else stable hash of path. */
export function videoKeyFor(file: {
  path: string;
  sourceId?: string | null;
  sourceUrl?: string | null;
}): string {
  const id = file.sourceId?.trim();
  if (id) return id;
  const fromUrl = file.sourceUrl ? extractYouTubeVideoId(file.sourceUrl) : null;
  if (fromUrl) return fromUrl;
  return `path:${pathHash(file.path)}`;
}

function readMap(): MaterialsMap {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(MATERIALS_LS_KEY) ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: MaterialsMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const v = value as Record<string, unknown>;
      if (!Array.isArray(v.items) || typeof v.edited !== "boolean") continue;
      const items = v.items.filter(
        (it): it is MaterialItem =>
          !!it &&
          typeof it === "object" &&
          typeof (it as MaterialItem).id === "string" &&
          typeof (it as MaterialItem).label === "string" &&
          typeof (it as MaterialItem).done === "boolean",
      );
      const tickStack = Array.isArray(v.tickStack)
        ? v.tickStack.filter((x): x is string => typeof x === "string")
        : undefined;
      out[key] = { items, edited: v.edited, ...(tickStack ? { tickStack } : {}) };
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(map: MaterialsMap): void {
  try {
    localStorage.setItem(MATERIALS_LS_KEY, JSON.stringify(map));
  } catch {
    /* quota / private mode */
  }
}

export function getMaterials(videoId: string): MaterialsEntry | null {
  const id = videoId.trim();
  if (!id) return null;
  return readMap()[id] ?? null;
}

export function setMaterials(videoId: string, items: MaterialItem[], edited = true): void {
  const id = videoId.trim();
  if (!id) return;
  const map = readMap();
  map[id] = { items: items.map((it) => ({ ...it })), edited, tickStack: [] };
  writeMap(map);
}

/** Tick the first unticked row; returns its id, or null when none left. */
export function tickMaterial(videoId: string): string | null {
  const id = videoId.trim();
  if (!id) return null;
  const map = readMap();
  const entry = map[id];
  if (!entry) return null;
  const target = entry.items.find((it) => !it.done);
  if (!target) return null;
  target.done = true;
  const stack = entry.tickStack ?? [];
  stack.push(target.id);
  entry.tickStack = stack;
  map[id] = entry;
  writeMap(map);
  return target.id;
}

/** Untick the most recently ticked row; returns its id, or null. */
export function untickMaterial(videoId: string): string | null {
  const id = videoId.trim();
  if (!id) return null;
  const map = readMap();
  const entry = map[id];
  if (!entry) return null;
  const stack = entry.tickStack ?? [];
  while (stack.length) {
    const itemId = stack.pop()!;
    const item = entry.items.find((it) => it.id === itemId);
    if (item && item.done) {
      item.done = false;
      entry.tickStack = stack;
      map[id] = entry;
      writeMap(map);
      return itemId;
    }
  }
  entry.tickStack = stack;
  map[id] = entry;
  writeMap(map);
  return null;
}

/** Drop the stored checklist so the next open re-parses the description. */
export function resetMaterials(videoId: string): void {
  const id = videoId.trim();
  if (!id) return;
  const map = readMap();
  if (!(id in map)) return;
  delete map[id];
  writeMap(map);
}
