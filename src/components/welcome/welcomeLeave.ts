import { invoke } from "@tauri-apps/api/core";
import { findByPath } from "@/lib/mediaPathMatch";
import { setCornerQuest } from "@/lib/starterProgress";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { closeWelcome, useWelcomeStore } from "./welcomeStore";
import type { WelcomeRoute } from "./WelcomeFirstOneIn";

/**
 * Where the welcome hands over to. The library has no way to highlight one item, so Open library shows the
 * newest first (the library sorts by date) and Play it goes straight to the player. Find a video, offered
 * only when the download was skipped, opens YouTube.
 */
export function openRoute(route: WelcomeRoute, filePath: string | null): void {
  const s = useRuforgeStore.getState();
  if (route === "browse") {
    s.setActiveTab("explorer");
    return;
  }
  if (route === "play" && filePath) {
    const file = findByPath(s.entries.filter((e) => e.kind === "media"), filePath);
    if (file) {
      void s.handlePlayFile(file);
      return;
    }
  }
  s.setActiveTab("media");
}

/**
 * The welcome gives way to the app while a download is still going: "Quest: download anything" waits in the
 * corner. Skipped in the replay, which has nothing real to wait for.
 */
export function collapseToCorner(browse: boolean): void {
  if (!useWelcomeStore.getState().demo) setCornerQuest(true);
  closeWelcome();
  if (browse) useRuforgeStore.getState().setActiveTab("explorer");
}

/** The failed-video "Update tools": yt-dlp is the part YouTube changes under it. */
export async function updateToolsFromWelcome(): Promise<void> {
  const { notify } = useRuforgeStore.getState();
  if (useWelcomeStore.getState().demo) {
    notify("Demo: tools would update here.");
    return;
  }
  try {
    await invoke("download_ytdlp_update");
    notify("Tools updated. Try the link again.");
  } catch {
    notify("The tools didn't update. Check your connection and try again.", "error");
  }
}
