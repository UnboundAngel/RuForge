import { useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { listenGameOverlayArrange } from "../lib/gameOverlayHost";

/** Music mini: stay always-on-top while the overlay is in arrange mode. */
export function useMusicMiniArrange() {
  useEffect(() => {
    const unlisten = listenGameOverlayArrange((active) => {
      if (active) void getCurrentWindow().setAlwaysOnTop(true).catch(() => undefined);
    });
    return () => void unlisten.then((u) => u());
  }, []);
}
