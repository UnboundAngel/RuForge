import { useEffect, type RefObject } from "react";

import { useNativeMediaSession, type NativeMediaSkips } from "@/hooks/useNativeMediaSession";
import {
  runPlayerHotkeyAction,
  type PlayerKeyboardShortcutHandlers,
} from "@/hooks/usePlayerKeyboardShortcuts";
import type { DesktopIslandControl } from "@/lib/desktopIslandBridge";
import { listenPrivateQueue } from "@/lib/privateMailbox";
import type { MediaFile } from "@/types";

/** Controls that reach the video mini from outside its window: the island, taskbar and Windows media session. */
export function useVideoMiniExternalControls(
  handlersRef: RefObject<PlayerKeyboardShortcutHandlers>,
  mediaRef: RefObject<HTMLMediaElement | null>,
  file: MediaFile | null,
  next: Pick<NativeMediaSkips, "canNext" | "onNext">,
): void {
  useEffect(() => {
    const unlisten = listenPrivateQueue<DesktopIslandControl>(
      "playback-surface-control",
      "playback-surface-control",
      (control) => {
        if (!control || typeof control !== "object") return;
        const handlers = handlersRef.current;
        if (control.type === "togglePlay") {
          runPlayerHotkeyAction("player.playPause", handlers);
          return;
        }
        if (control.type === "skipNext") {
          runPlayerHotkeyAction("player.nextChapter", handlers);
          return;
        }
        if (control.type === "skipBy" && typeof control.delta === "number") {
          handlers.skip(control.delta);
        }
      },
    );
    return () => void unlisten.then((u) => u());
  }, [handlersRef]);

  // The video mini keeps no history, so previous restarts the current track.
  useNativeMediaSession(mediaRef, file, {
    ...next,
    canPrev: true,
    onPrev: () => {
      if (mediaRef.current) mediaRef.current.currentTime = 0;
    },
  });
}
