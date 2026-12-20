import { useEffect } from "react";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { applyCodecPackProgress, offerCodecPack } from "@/lib/codecPackFlow";
import { isLinuxPlatform } from "@/platformPaths";
import { isWelcomeOpen } from "@/components/welcome/welcomeStore";

const MEDIA_ERR_DECODE = 3;
const MEDIA_ERR_SRC_NOT_SUPPORTED = 4;
const LAUNCH_DELAY_MS = 4000;

/** Mount once at the app root. Offers the Linux codec pack at launch and when a track fails to decode. */
export function useCodecPack(): void {
  useEffect(() => {
    if (!isLinuxPlatform() || getCurrentWindow().label !== "main") return;
    const off = listen<{ phase: string; error: string | null }>("codec-pack-install", (e) =>
      applyCodecPackProgress(e.payload),
    );
    // Media errors do not bubble, so the capture phase is the only way to see every element.
    const onError = (e: Event) => {
      const el = e.target;
      if (!(el instanceof HTMLMediaElement)) return;
      const code = el.error?.code;
      if (code === MEDIA_ERR_DECODE || code === MEDIA_ERR_SRC_NOT_SUPPORTED) void offerCodecPack(el);
    };
    document.addEventListener("error", onError, true);
    // The welcome carries its own codec row, so the launch notice waits for a launch without it.
    const launch = window.setTimeout(() => {
      if (!isWelcomeOpen()) void offerCodecPack();
    }, LAUNCH_DELAY_MS);
    return () => {
      window.clearTimeout(launch);
      document.removeEventListener("error", onError, true);
      void off.then((fn) => fn());
    };
  }, []);
}
