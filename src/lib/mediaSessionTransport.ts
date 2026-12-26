import { localImageSrc } from "@/lib/localImageSrc";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { activeMainPlaybackBridge } from "@/lib/activityIslandResolve";
import { noteIslandSkipDir } from "@/lib/islandSkipDirection";
import {
  getMainPlaybackBridge,
  subscribeMainPlaybackBridge,
} from "@/lib/mainPlaybackBridge";
import { createNativeMediaSync, nowPlayingMeta } from "@/lib/nativeMediaControls";
import { hasNativeMediaSession } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";

function canUseMediaSession(): boolean {
  return typeof navigator !== "undefined" && "mediaSession" in navigator;
}

function applyTransport(action: "play" | "pause" | "prev" | "next"): void {
  const bridge = getMainPlaybackBridge();
  if (!bridge) return;

  if (action === "play") {
    if (bridge.paused) bridge.togglePlay?.();
    return;
  }
  if (action === "pause") {
    if (!bridge.paused) bridge.togglePlay?.();
    return;
  }
  if (action === "prev") {
    noteIslandSkipDir(-1);
    if (bridge.skipPrev) {
      bridge.skipPrev();
      return;
    }
    if (bridge.seek && bridge.currentTime > 0) {
      bridge.seek(0);
    }
    return;
  }
  if (action === "next") {
    noteIslandSkipDir(1);
    bridge.skipNext?.();
  }
}

/** Windows: the Rust-owned media session, so the flyout and media keys say RuForge. */
function setupNativeMediaTransport(): () => void {
  if (getCurrentWebviewWindow().label !== "main") return () => undefined;

  const sync = createNativeMediaSync((action) => {
    if (action.type === "seek") {
      getMainPlaybackBridge()?.seek?.(action.seconds);
      return;
    }
    applyTransport(action.type === "stop" ? "pause" : action.type);
  });

  const refresh = () => {
    const st = useRuforgeStore.getState();
    const file = st.playingFile;
    const bridge = activeMainPlaybackBridge(st.activityOwner, file);
    if (!file || !bridge) {
      sync.push(null);
      return;
    }
    sync.push({
      ...nowPlayingMeta(file),
      playing: !bridge.paused,
      muted: st.isMuted || st.volume === 0,
      position: Math.max(0, bridge.currentTime),
      duration: bridge.duration,
      canPrev: Boolean(bridge.skipPrev ?? bridge.seek),
      canNext: Boolean(bridge.skipNext) && (bridge.hasNextInQueue ?? true),
    });
  };

  refresh();
  const unsubBridge = subscribeMainPlaybackBridge(refresh);
  const unsubStore = useRuforgeStore.subscribe(refresh);
  return () => {
    unsubBridge();
    unsubStore();
    sync.dispose();
  };
}

function syncMediaSessionPlaybackState(): void {
  const bridge = getMainPlaybackBridge();
  const file = useRuforgeStore.getState().playingFile;
  if (!bridge || !file) {
    navigator.mediaSession.playbackState = "none";
    return;
  }
  navigator.mediaSession.playbackState = bridge.paused ? "paused" : "playing";
}

function syncMediaSessionMetadata(): void {
  const file = useRuforgeStore.getState().playingFile;
  if (!file) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const { title, artist, coverPath } = nowPlayingMeta(file);
  navigator.mediaSession.metadata = new MediaMetadata({
    title,
    artist,
    artwork: coverPath ? [{ src: localImageSrc(coverPath) }] : [],
  });
}

function syncMediaSessionPosition(): void {
  const bridge = getMainPlaybackBridge();
  if (!bridge || !(bridge.duration > 0)) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: bridge.duration,
      playbackRate: 1,
      position: Math.min(bridge.duration, Math.max(0, bridge.currentTime)),
    });
  } catch {
    /* WebView may reject invalid position updates */
  }
}

/**
 * OS / keyboard media keys. Windows goes through the native session; elsewhere
 * nexttrack / previoustrack need Media Session handlers on the main webview.
 */
export function setupMediaSessionTransport(): () => void {
  if (hasNativeMediaSession()) return setupNativeMediaTransport();
  if (!canUseMediaSession()) {
    return () => undefined;
  }

  const setHandler = (
    action: MediaSessionAction,
    handler: MediaSessionActionHandler | null,
  ) => {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      /* action unsupported in this WebView */
    }
  };

  setHandler("play", () => applyTransport("play"));
  setHandler("pause", () => applyTransport("pause"));
  setHandler("stop", () => applyTransport("pause"));
  setHandler("previoustrack", () => applyTransport("prev"));
  setHandler("nexttrack", () => applyTransport("next"));
  setHandler("seekbackward", (details) => {
    const bridge = getMainPlaybackBridge();
    if (!bridge?.seek) return;
    const offset = details.seekOffset ?? 10;
    bridge.seek(Math.max(0, bridge.currentTime - offset));
  });
  setHandler("seekforward", (details) => {
    const bridge = getMainPlaybackBridge();
    if (!bridge?.seek) return;
    const offset = details.seekOffset ?? 10;
    const end = bridge.duration > 0 ? bridge.duration : bridge.currentTime + offset;
    bridge.seek(Math.min(end, bridge.currentTime + offset));
  });
  setHandler("seekto", (details) => {
    const bridge = getMainPlaybackBridge();
    if (!bridge?.seek || details.seekTime == null) return;
    bridge.seek(details.seekTime);
  });

  const refresh = () => {
    syncMediaSessionMetadata();
    syncMediaSessionPlaybackState();
    syncMediaSessionPosition();
  };

  refresh();
  const unsubBridge = subscribeMainPlaybackBridge(refresh);
  const unsubStore = useRuforgeStore.subscribe(refresh);

  return () => {
    unsubBridge();
    unsubStore();
    setHandler("play", null);
    setHandler("pause", null);
    setHandler("stop", null);
    setHandler("previoustrack", null);
    setHandler("nexttrack", null);
    setHandler("seekbackward", null);
    setHandler("seekforward", null);
    setHandler("seekto", null);
    navigator.mediaSession.metadata = null;
    navigator.mediaSession.playbackState = "none";
  };
}
