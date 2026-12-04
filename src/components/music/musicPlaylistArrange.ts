import { askConfirmOptOut } from "@/components/ConfirmDialog";
import { useRuforgeStore } from "@/store/ruforgeStore";
import {
  addPathsToRecord,
  loadVirtualPlaylistRecords,
  mutateVirtualRecords,
} from "@/virtualPlaylists";

/** Saves `ids` as the Custom order. Leaves updatedAt alone so Recents does not shuffle. */
export function saveLibraryOrder(ids: string[]): void {
  const pos = new Map(ids.map((id, i) => [id, i]));
  mutateVirtualRecords((recs) =>
    recs.map((r) => {
      const i = pos.get(r.id);
      return i === undefined || r.libraryOrder === i ? r : { ...r, libraryOrder: i };
    }),
  );
  useRuforgeStore.getState().refreshVirtualPlaylists();
}

export type MergeInfo = { source: string; target: string; preview: string | null; detail: string };

/**
 * Asks first ("Merge playlists?", with a box to stop asking), then merges. The dialog is
 * skipped once the box was ticked; Undo on the notice still covers a slip.
 */
export async function confirmAndMergeMusicPlaylists(sourceId: string, targetId: string, info: MergeInfo): Promise<void> {
  const store = useRuforgeStore.getState();
  if (!store.settings.musicMergeNoConfirm) {
    const options = {
      title: "Merge playlists?",
      message: `The songs in ${info.source} move into ${info.target}, and ${info.source} is removed.`,
      confirmLabel: "Merge",
      tone: "accent" as const,
      theme: "music" as const,
      item: { preview: info.preview, title: info.source, detail: info.detail },
      emphasis: [info.source, info.target],
    };
    const { approved, optedOut } = await askConfirmOptOut({ ...options, optOutLabel: "Don't ask next time" });
    if (!approved) return;
    if (optedOut) void store.updateSetting("musicMergeNoConfirm", true);
  }
  mergeMusicPlaylists(sourceId, targetId, info);
}

/** Adds the source's songs to the target and removes the source, with Undo on the notice. */
export function mergeMusicPlaylists(sourceId: string, targetId: string, labels: { source: string; target: string }): void {
  if (sourceId === targetId) return;
  const before = loadVirtualPlaylistRecords();
  const sourceIndex = before.findIndex((r) => r.id === sourceId);
  const source = before[sourceIndex];
  const target = before.find((r) => r.id === targetId);
  if (!source || !target) return;

  const store = useRuforgeStore.getState();
  mutateVirtualRecords((recs) =>
    recs.map((r) => (r.id === targetId ? addPathsToRecord(r, source.items.map((i) => i.path)) : r)),
  );
  store.deleteVirtualPlaylist(sourceId);

  store.notify(`Merged ${labels.source} into ${labels.target}`, "info", {
    label: "Undo",
    run: () => {
      mutateVirtualRecords((recs) => {
        const next = recs.filter((r) => r.id !== sourceId).map((r) => (r.id === targetId ? target : r));
        next.splice(Math.min(sourceIndex, next.length), 0, source);
        return next;
      });
      useRuforgeStore.getState().refreshVirtualPlaylists();
    },
  });
}
