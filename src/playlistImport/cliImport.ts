import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { libraryTracksFor } from "@/components/music/useMusicPlaylists";
import { bumpCounter } from "@/lib/activityLog";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { planCliImport } from "./cliImportPlan";
import { confirmDiscardReview, startPlaylistImport } from "./importSession";
import { useImportSession } from "./importSessionStore";

/** Must match `PENDING_EVENT` in `src-tauri/src/playlist_import_cli/mod.rs`. */
const PENDING_EVENT = "ruforge:playlist-import-pending";

async function applyCliImport(text: string): Promise<void> {
  const store = useRuforgeStore.getState();
  // The import modal is mounted in the Music shell, and the discard question should show over it.
  if (store.navMode !== "music") store.setNavMode("music");
  if (!(await confirmDiscardReview())) {
    store.notify("Kept your review; the playlist from the terminal wasn't opened", "info");
    return;
  }
  bumpCounter("feature:playlist_import_terminal");
  const plan = planCliImport(text);
  if (plan.kind === "paste") {
    useImportSession.setState({ open: true, phase: "paste", targetId: null, draft: plan.draft, draftError: plan.error });
    return;
  }
  useImportSession.setState({ open: true, targetId: null, draftError: null });
  // Matching runs for minutes; the next terminal import shouldn't wait on it.
  void startPlaylistImport(plan.parsed, libraryTracksFor(useRuforgeStore.getState().entries));
}

/** Main window only. Pulls once on attach because a cold start stores the playlist before this listens. */
export async function startCliImportListener(): Promise<UnlistenFn> {
  let busy = false;
  let missed = false;
  const pull = async (): Promise<void> => {
    if (busy) {
      missed = true;
      return;
    }
    busy = true;
    try {
      const text = await invoke<string | null>("take_pending_playlist_import");
      if (text) await applyCliImport(text);
    } catch (e) {
      console.error("take_pending_playlist_import failed", e);
    } finally {
      busy = false;
    }
    // A ping that came while the discard question was up still has its playlist waiting in Rust.
    if (missed) {
      missed = false;
      await pull();
    }
  };
  const unlisten = await listen(PENDING_EVENT, () => void pull());
  void pull();
  return unlisten;
}
