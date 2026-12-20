import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { albumKeyFromFile } from "./musicShelfDedup";

export function collectLikedCoverPaths(files: MediaFile[], max = 4): string[] {
  const paths: string[] = [];
  const seen = new Set<string>();
  for (const f of files) {
    const cover = bestCoverPath(f);
    if (!cover) continue;
    // Each downloaded track carries its own copy of the album art, so one album is one tile.
    const album = albumKeyFromFile(f);
    const key = album ? `album:${album}` : cover;
    if (seen.has(key)) continue;
    seen.add(key);
    paths.push(cover);
    if (paths.length >= max) break;
  }
  return paths;
}
