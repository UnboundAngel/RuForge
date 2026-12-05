import { runExplorerProfileProbe } from "@/lib/youtubeProfileProbeRunner";
import { useRuforgeStore } from "@/store/ruforgeStore";

const REPROBE_MS = 5000;
// Short enough that one probe finishes before the next starts (about 650 ms per tick).
const REPROBE_TICKS = 6;
const ATTEMPT_MAX_MS = 5 * 60_000;

let timer: ReturnType<typeof setInterval> | null = null;
let deadline = 0;

function signedInWithAvatar(): boolean {
  const { youtubeSessionStatus, youtubeExplorerProfile } = useRuforgeStore.getState();
  return youtubeSessionStatus === "signed-in" && !!youtubeExplorerProfile?.avatarUrl;
}

/** Ends the attempt; a spinner left over from it falls back to Log in. */
export function endYoutubeLoginAttempt(): void {
  if (timer !== null) {
    clearInterval(timer);
    timer = null;
  }
  const { youtubeSessionStatus, setYoutubeProfileSession } = useRuforgeStore.getState();
  if (youtubeSessionStatus === "pending") {
    setYoutubeProfileSession({ status: "signed-out", profile: null });
  }
}

function tick(): void {
  const { activeTab } = useRuforgeStore.getState();
  if (activeTab !== "explorer" || signedInWithAvatar() || Date.now() >= deadline) {
    endYoutubeLoginAttempt();
    return;
  }
  void runExplorerProfileProbe("login-nav", REPROBE_TICKS);
}

/**
 * The Explorer webview gives no navigation signal when Google sends the user back to YouTube, so
 * while a sign-in is in progress the page is re-probed on a timer. It stops once the session
 * shows, the user leaves the Explorer tab, or the time cap passes.
 */
export function startYoutubeLoginAttempt(): void {
  deadline = Date.now() + ATTEMPT_MAX_MS;
  if (timer !== null) return;
  timer = setInterval(tick, REPROBE_MS);
}
