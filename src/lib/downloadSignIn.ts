import type { DownloadYoutubeAuth } from "@/lib/downloadFailureReason";
import { openExplorerForLogin } from "@/lib/openExplorerForLogin";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { RuforgeStore } from "@/store/ruforgeStoreTypes";
import { normalizeBrowserContext } from "@/store/types";

// Same cap as the Explorer's own sign-in attempt (youtubeLoginAttempt.ts).
const WAIT_MS = 5 * 60_000;

let waiting: (() => void)[] | null = null;

/** Downloads only send cookies from the picked source, so None counts as signed out even if the Explorer is signed in. */
export function downloadYoutubeAuth(s: Pick<RuforgeStore, "settings" | "youtubeSessionStatus">): DownloadYoutubeAuth {
  const source = normalizeBrowserContext(s.settings.browserContext);
  if (source && source !== "ruforge") return "other-source";
  return source === "ruforge" && s.youtubeSessionStatus === "signed-in" ? "signed-in" : "signed-out";
}

function retrySignedIn(retries: (() => void)[]): void {
  const s = useRuforgeStore.getState();
  if (!normalizeBrowserContext(s.settings.browserContext)) {
    void s.updateSetting("browserContext", "ruforge");
  }
  s.notify("Signed in, so RuForge is trying again.", "info");
  for (const retry of retries) retry();
}

/**
 * Points downloads at the Explorer's sign-in and retries. Signed out, it opens the Explorer sign-in
 * first and retries once the session shows; past the cap the downloads just stay failed.
 */
export function signInAndRetryDownloads(retry: () => void): void {
  if (useRuforgeStore.getState().youtubeSessionStatus === "signed-in") {
    retrySignedIn([retry]);
    return;
  }
  if (waiting) {
    waiting.push(retry);
  } else {
    const retries = [retry];
    waiting = retries;
    const stop = () => {
      unsubscribe();
      clearTimeout(timer);
      waiting = null;
    };
    const unsubscribe = useRuforgeStore.subscribe((st) => {
      if (st.youtubeSessionStatus !== "signed-in") return;
      stop();
      retrySignedIn(retries);
    });
    const timer = setTimeout(stop, WAIT_MS);
  }
  openExplorerForLogin();
}
