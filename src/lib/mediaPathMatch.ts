import { pathKey as filePathKey } from "@/lib/pathKey";
/** Windows-safe key for path lookups: one form for gallery rows and Rust/ffmpeg paths. */
export const mediaPathKey = (path: string) => filePathKey(path);

export function mediaPathsMatch(a: string, b: string): boolean {
  return mediaPathKey(a) === mediaPathKey(b);
}

type HasPath = { path: string };

const pathIndexes = new WeakMap<readonly HasPath[], Map<string, number>>();

/** First index of each path key in `list`, built once per array (lists are replaced, never mutated). */
export function indexByPathKey(list: readonly HasPath[]): Map<string, number> {
  let index = pathIndexes.get(list);
  if (!index) {
    index = new Map();
    for (let i = 0; i < list.length; i++) {
      const key = mediaPathKey(list[i]!.path);
      if (!index.has(key)) index.set(key, i);
    }
    pathIndexes.set(list, index);
  }
  return index;
}

export function indexOfPath(list: readonly HasPath[], path: string): number {
  return indexByPathKey(list).get(mediaPathKey(path)) ?? -1;
}

export function findByPath<T extends HasPath>(list: readonly T[], path: string): T | null {
  const i = indexOfPath(list, path);
  return i < 0 ? null : list[i]!;
}

export function isPathInExtractingSet(
  filePath: string,
  extractingByPath: Record<string, boolean>,
): boolean {
  return Object.keys(extractingByPath).some(
    (p) => extractingByPath[p] && mediaPathsMatch(p, filePath),
  );
}
