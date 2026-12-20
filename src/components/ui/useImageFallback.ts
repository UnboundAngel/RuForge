import { useCallback, useMemo, useState } from "react";
import { isLocalImageKnownMissing, localImageSrc, markLocalImageMissing } from "@/lib/localImageSrc";

type Candidate = string | null | undefined;
export type ImageCandidates = Candidate | readonly Candidate[];

function candidateList(candidates: ImageCandidates): string[] {
  const raw = Array.isArray(candidates) ? candidates : [candidates];
  return [...new Set(raw.filter((c): c is string => typeof c === "string" && c.trim() !== ""))];
}

/**
 * Tries `candidates` in order, stepping to the next on a load error. `src` is null once all
 * have failed; `path` is the candidate as passed (before `local` conversion).
 * A new candidate list starts over from the first.
 */
export function useImageFallback(candidates: ImageCandidates, opts: { local?: boolean; thumb?: boolean } = {}) {
  const rawKey = candidateList(candidates).join("\n");
  const local = !!opts.local;
  // Filtered once per candidate list, so marking a miss below does not shift the walk mid-way.
  const list = useMemo(() => {
    const raw = rawKey ? rawKey.split("\n") : [];
    return local ? raw.filter((p) => !isLocalImageKnownMissing(p)) : raw;
  }, [rawKey, local]);
  const key = list.join("\n");
  const [failed, setFailed] = useState({ key, count: 0 });
  const count = failed.key === key ? failed.count : 0;
  const path = list[count] ?? null;
  // Several imgs can share one onError; each failed candidate must advance the walk only once.
  const onError = useCallback(() => {
    if (local && path) markLocalImageMissing(path);
    setFailed((f) => {
      const current = f.key === key ? f.count : 0;
      return current === count ? { key, count: count + 1 } : f;
    });
  }, [key, local, path, count]);
  const src = path && opts.local ? localImageSrc(path, { thumb: opts.thumb }) : path;
  return { src, path, onError };
}
