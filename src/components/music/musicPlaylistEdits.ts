import { mediaPathKey } from "@/lib/mediaPathMatch";
import { mutateVirtualRecords, type VirtualPlaylistItem, type VirtualPlaylistRecord } from "@/virtualPlaylists";
import { useRuforgeStore } from "@/store/ruforgeStore";

function edit(id: string, fn: (r: VirtualPlaylistRecord) => VirtualPlaylistRecord) {
  mutateVirtualRecords((recs) => recs.map((r) => (r.id === id ? fn(r) : r)));
  useRuforgeStore.getState().refreshVirtualPlaylists();
}

/**
 * Puts `paths` as one block right before `beforePath` (null: the end). Songs already in the
 * playlist move there and keep their date added; new ones are added.
 */
export function placePathsInPlaylist(id: string, paths: string[], beforePath: string | null) {
  const now = Date.now();
  edit(id, (r) => {
    const existing = new Map(r.items.map((i) => [mediaPathKey(i.path), i]));
    const movingKeys = new Set<string>();
    const moving: VirtualPlaylistItem[] = [];
    for (const path of paths) {
      const k = mediaPathKey(path);
      if (movingKeys.has(k)) continue;
      movingKeys.add(k);
      moving.push(existing.get(k) ?? { path, addedAt: now });
    }
    const rest = r.items.filter((i) => !movingKeys.has(mediaPathKey(i.path)));
    const beforeKey = beforePath && mediaPathKey(beforePath);
    let at = beforeKey ? rest.findIndex((i) => mediaPathKey(i.path) === beforeKey) : -1;
    if (at < 0) at = rest.length;
    const items = [...rest.slice(0, at), ...moving, ...rest.slice(at)];
    const same = items.length === r.items.length && items.every((i, n) => i === r.items[n]);
    return same ? r : { ...r, items, updatedAt: now };
  });
}

/** Points every playlist entry for a moved file at its new path. */
export function relinkPlaylistPaths(moves: Map<string, string>) {
  if (moves.size === 0) return;
  const lookup = new Map([...moves].map(([from, to]) => [mediaPathKey(from), to]));
  const now = Date.now();
  mutateVirtualRecords((recs) =>
    recs.map((r) => {
      let touched = false;
      const seen = new Set<string>();
      const items: VirtualPlaylistItem[] = [];
      for (const i of r.items) {
        const to = lookup.get(mediaPathKey(i.path));
        const item = to ? { ...i, path: to } : i;
        touched ||= !!to;
        // The file may already sit in the playlist under its new path; keep one entry.
        const k = mediaPathKey(item.path);
        if (seen.has(k)) continue;
        seen.add(k);
        items.push(item);
      }
      const thumb = r.thumbnailPath && lookup.get(mediaPathKey(r.thumbnailPath));
      if (!touched && !thumb) return r;
      return { ...r, items, thumbnailPath: thumb || r.thumbnailPath, updatedAt: now };
    }),
  );
  useRuforgeStore.getState().refreshVirtualPlaylists();
}
