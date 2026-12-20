import { useRuforgeStore } from "@/store/ruforgeStore";
import { restoreDevCaptures, trashDevCaptures } from "./devCaptureIpc";
import { notifyDevCapturesChanged } from "./devCapturesEvents";

/** Moves captures to the app trash and offers Undo on the toast; no confirm dialog, nothing is lost. */
export async function trashDevCapturesWithUndo(names: string[]): Promise<void> {
  if (names.length === 0) return;
  const notify = useRuforgeStore.getState().notify;
  try {
    const batch = await trashDevCaptures(names);
    notifyDevCapturesChanged();
    notify(names.length === 1 ? "Moved to trash" : `Moved ${names.length} to trash`, "info", {
      label: "Undo",
      run: () => void undoTrash(batch),
    });
  } catch (e) {
    notify(`Couldn't move to trash: ${String(e)}`, "error");
  }
}

async function undoTrash(batch: string): Promise<void> {
  const notify = useRuforgeStore.getState().notify;
  try {
    const taken = await restoreDevCaptures(batch);
    notifyDevCapturesChanged();
    if (taken.length > 0) notify(`${taken.length} not restored, a shot with that name exists again`, "error");
  } catch (e) {
    notify(`Couldn't restore: ${String(e)}`, "error");
  }
}
