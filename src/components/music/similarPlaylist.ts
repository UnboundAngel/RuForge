import { askConfirm } from "@/components/ConfirmDialog";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { bestCoverPath } from "@/mediaKind";
import type { MediaFile } from "@/types";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isMusicPlaylistRecord, loadVirtualPlaylistRecords, type VirtualPlaylistRecord } from "@/virtualPlaylists";
import { songs } from "./library-sidebar/songCount";

export type SimilarPlaylist = { record: VirtualPlaylistRecord; shared: number };

// "Yeat (2)", "Yeat copy" and "yeat!" are the same name; "My Playlist #3" keeps its number.
const titleKey = (title: string) =>
  title
    .toLowerCase()
    .replace(/\s*(\(\d+\)|copy)\s*$/, "")
    .replace(/[^\p{L}\p{N}#]+/gu, " ")
    .trim();

/**
 * The music playlist a new one with this title and these songs would duplicate: mostly the
 * same songs, or the same name with some songs in common. Most shared songs wins.
 */
export function findSimilarMusicPlaylist(
  records: VirtualPlaylistRecord[],
  title: string,
  paths: string[],
): SimilarPlaylist | null {
  const keys = new Set(paths.map(mediaPathKey));
  const name = titleKey(title);
  let best: SimilarPlaylist | null = null;
  for (const record of records) {
    if (!isMusicPlaylistRecord(record) || record.dismissed || record.system) continue;
    const theirs = new Set(record.items.map((i) => mediaPathKey(i.path)));
    let shared = 0;
    for (const k of keys) if (theirs.has(k)) shared++;
    const union = keys.size + theirs.size - shared;
    const mostlyIn = keys.size >= 3 && shared / keys.size >= 0.8;
    const sameSet = shared >= 2 && shared / union >= 0.6;
    const sameName =
      name !== "" && name === titleKey(record.title) && (keys.size === 0 || theirs.size === 0 || shared / keys.size >= 0.3);
    if (!mostlyIn && !sameSet && !sameName) continue;
    if (!best || shared > best.shared || (shared === best.shared && record.updatedAt > best.record.updatedAt)) {
      best = { record, shared };
    }
  }
  return best;
}

/** True when the user wants the new songs in the existing playlist instead of a second one. */
export function askMergeIntoSimilar({ record, shared }: SimilarPlaylist, files: MediaFile[]): Promise<boolean> {
  const theirs = new Set(record.items.map((i) => mediaPathKey(i.path)));
  const art = files.find((f) => theirs.has(mediaPathKey(f.path))) ?? files[0];
  const message =
    shared > 0
      ? `This looks a lot like ${record.title}, which already has ${shared === 1 ? "one" : shared} of these songs. Put them together in ${record.title} instead of making a second playlist?`
      : `You already have a playlist called ${record.title}. Put these songs in it instead of making a second one?`;
  return askConfirm({
    title: "You might have this one",
    message,
    confirmLabel: "Merge",
    cancelLabel: "Keep both",
    tone: "accent",
    theme: "music",
    item: { preview: record.thumbnailPath ?? (art ? bestCoverPath(art) : null), title: record.title, detail: `Playlist · ${songs(record.items.length)}` },
    emphasis: [record.title],
  });
}

/**
 * Asks before making a playlist that looks like one the user already has. Resolves with the
 * existing playlist's id when the user merges (songs added there), null to make the new one.
 */
export async function offerMergeIntoSimilar(title: string, files: MediaFile[]): Promise<string | null> {
  const paths = files.map((f) => f.path);
  const hit = findSimilarMusicPlaylist(loadVirtualPlaylistRecords(), title, paths);
  if (!hit || !(await askMergeIntoSimilar(hit, files))) return null;
  const { record, shared } = hit;
  const store = useRuforgeStore.getState();
  store.addToVirtualPlaylist(record.id, paths);
  const added = paths.length - shared;
  store.notify(added > 0 ? `Added ${songs(added)} to ${record.title}` : `Everything was already in ${record.title}`);
  return record.id;
}
