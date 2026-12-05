import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isMilestoneNote, statsTakeMilestoneNotes } from "./activityStats";
import { recordNotification } from "@/notifications/recordNotification";
import { backfillRecordValues } from "./statsRecordBackfill";

const EVENT = "stats-milestones";

function isMainWindow(): boolean {
  try {
    return getCurrentWindow().label === "main";
  } catch {
    return false;
  }
}

const drainedListeners = new Set<() => void>();

/** Runs after a drain recorded at least one milestone note, so open views can pick up the new tier. */
export function onMilestoneNotesDrained(fn: () => void): () => void {
  drainedListeners.add(fn);
  return () => {
    drainedListeners.delete(fn);
  };
}

async function drainNotes(): Promise<void> {
  try {
    const notes = (await statsTakeMilestoneNotes()).filter(isMilestoneNote);
    for (const note of notes) {
      recordNotification({
        id: `stats:${note.id}`,
        source: "stats",
        kind: "stats-milestone",
        title: note.title,
        subtitle: note.subtitle,
        thumbnail: null,
        channelId: null,
        createdAt: note.createdAt,
        read: false,
        actions: [],
        ref: {},
        record: note.value != null ? { value: note.value, previous: note.previous, titles: note.titles } : undefined,
      });
    }
    if (notes.length) drainedListeners.forEach((fn) => fn());
  } catch (e) {
    console.warn("[statsMilestones] drain failed", e);
  }
}

/** Main window only: empty ping from Rust, then pull notes through the command. */
export async function startStatsMilestoneHost(): Promise<() => void> {
  if (!isMainWindow()) return () => undefined;
  void drainNotes().then(backfillRecordValues);
  const unlisten = await listen(EVENT, () => {
    void drainNotes();
  });
  return () => {
    unlisten();
  };
}
