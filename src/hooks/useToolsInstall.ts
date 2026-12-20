import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { showTip, useTips } from "@/components/tips/tipStore";
import { isWelcomeOpen } from "@/components/welcome/welcomeStore";
import { welcomeRanThisSession } from "@/lib/starterProgress";
import { getOnboardingIslandOccupied } from "@/lib/onboardingRadialBridge";
import {
  applyDenoProgress,
  applyToolsProgress,
  applyYtdlpUpdateProgress,
  installTools,
  isToolsInstalling,
  refreshToolsStatus,
} from "@/lib/toolsInstallFlow";
import { toolsMissing, type ToolsInstallProgress } from "@/store/toolsInstallStore";

let promptedThisSession = false;

const PROMPT_DELAY_MS = 1500;
const DEFERRED_KEY = "ruforge-tools-offer-deferred";

/** True once the user answered "Later"; the Download tab offer takes over from the launch popup. */
function toolsOfferDeferred(): boolean {
  try {
    return localStorage.getItem(DEFERRED_KEY) === "1";
  } catch {
    return false;
  }
}

function deferToolsOffer(): void {
  try {
    localStorage.setItem(DEFERRED_KEY, "1");
  } catch {
    /* ignore quota / private mode */
  }
}

/** The popup stays out of a first-run welcome, a deferred offer, and anything already asking for attention. */
function popupAllowed(): boolean {
  return (
    !toolsOfferDeferred() &&
    !isWelcomeOpen() &&
    !welcomeRanThisSession() &&
    !getOnboardingIslandOccupied() &&
    useTips.getState().queue.length === 0
  );
}

function showToolsOfferTip(mb: number): void {
  let accepted = false;
  showTip({
    id: "tools-offer",
    message: `Downloads need ffmpeg and yt-dlp first. One time, about ${mb} MB.`,
    emphasis: `about ${mb} MB`,
    action: {
      label: "Download",
      run: () => {
        accepted = true;
        void installTools();
      },
    },
    dismissLabel: "Later",
    anchor: "downloads",
    onClose: () => {
      if (!accepted) deferToolsOffer();
    },
  });
}

/** Mount once at the app root. Tracks the tools install and offers it at launch when tools are missing. */
export function useToolsInstall(): void {
  useEffect(() => {
    if (getCurrentWindow().label !== "main") return;
    let disposed = false;
    const unlisteners: (() => void)[] = [];
    let promptTimer: number | undefined;

    void (async () => {
      const registered = await Promise.all([
        listen<ToolsInstallProgress>("tools-install-progress", (e) => applyToolsProgress(e.payload)),
        listen<{ phase: string; percent?: number | null }>("ytdlp-update-download-progress", (e) =>
          applyYtdlpUpdateProgress(e.payload),
        ),
        listen<{ phase: string; percent?: number | null }>("deno-download-progress", (e) =>
          void applyDenoProgress(e.payload),
        ),
      ]);
      if (disposed) {
        registered.forEach((un) => un());
        return;
      }
      unlisteners.push(...registered);

      const status = await refreshToolsStatus();
      if (disposed || !status || !toolsMissing(status) || status.installing) return;
      if (promptedThisSession) return;
      promptedThisSession = true;
      if (!popupAllowed()) return;
      // Lets the launch settle first, so the welcome or an onboarding tip that opens late still wins.
      promptTimer = window.setTimeout(() => {
        if (isToolsInstalling() || !popupAllowed()) return;
        showToolsOfferTip(Math.max(1, Math.round(status.downloadBytes / (1024 * 1024))));
      }, PROMPT_DELAY_MS);
    })();

    return () => {
      disposed = true;
      window.clearTimeout(promptTimer);
      unlisteners.forEach((un) => un());
    };
  }, []);
}
