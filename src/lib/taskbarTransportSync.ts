import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { primaryArtist } from "@/components/music/musicArtist";
import { musicTrackIdentityKey } from "@/components/music/musicShelfDedup";
import { activeMainPlaybackBridge } from "@/lib/activityIslandResolve";
import { noteIslandSkipDir } from "@/lib/islandSkipDirection";
import {
  getMainPlaybackBridge,
  subscribeMainPlaybackBridge,
} from "@/lib/mainPlaybackBridge";
import { getPlaybackMediaElement } from "@/lib/playbackMediaElement";
import { isAudioOnlyPath } from "@/mediaKind";
import { isWindowsTauri } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";

type TaskbarTransportAction = "prev" | "play_pause" | "next" | "like";

const LIKE_ANIM_FRAMES = 9;
const LIKE_ANIM_MS = 40;

let likeAnimToken = 0;

type SyncPayload = {
  likeAnimFrame?: number;
  likeAnimFrames?: number;
  /** Send even if nothing changed (the thumbbar was just rebuilt). */
  force?: boolean;
};

/** Last state sent to Rust; the store changes far more often than the buttons do. */
let lastSyncKey: string | null = null;

function pushTaskbarTransportSync(payload: SyncPayload = {}): void {
  if (!isWindowsTauri()) return;

  const st = useRuforgeStore.getState();
  const file = st.playingFile;
  const bridge = activeMainPlaybackBridge(st.activityOwner, file);
  const active = bridge !== null;
  const likeAvailable = active && file !== null && isAudioOnlyPath(file.path);
  const liked =
    likeAvailable &&
    file !== null &&
    st.musicLikedKeys.includes(musicTrackIdentityKey(file, primaryArtist));

  const syncArgs: Record<string, unknown> = {
    active,
    paused: bridge?.paused ?? true,
    hasPrev: active && (bridge?.hasPrevInQueue ?? false),
    hasNext: active && (bridge?.hasNextInQueue ?? false),
    likeAvailable,
    liked,
  };
  if (payload.likeAnimFrame != null) {
    syncArgs.likeAnimFrame = payload.likeAnimFrame;
  }
  if (payload.likeAnimFrames != null) {
    syncArgs.likeAnimFrames = payload.likeAnimFrames;
  }

  const key = JSON.stringify(syncArgs);
  if (!payload.force && key === lastSyncKey) return;
  lastSyncKey = key;
  void invoke("sync_taskbar_transport", syncArgs).catch(() => {
    lastSyncKey = null;
  });
}

async function runLikeThumbbarAnim(): Promise<void> {
  const token = ++likeAnimToken;
  for (let frame = 0; frame < LIKE_ANIM_FRAMES; frame++) {
    if (token !== likeAnimToken) return;
    pushTaskbarTransportSync({
      likeAnimFrame: frame,
      likeAnimFrames: LIKE_ANIM_FRAMES,
    });
    await new Promise<void>((resolve) => {
      window.setTimeout(resolve, LIKE_ANIM_MS);
    });
  }
  if (token === likeAnimToken) {
    pushTaskbarTransportSync();
  }
}

function executeTaskbarTransport(action: "prev" | "play_pause" | "next"): void {
  const bridge = getMainPlaybackBridge();
  if (bridge) {
    if (action === "prev") bridge.skipPrev?.();
    else if (action === "next") bridge.skipNext?.();
    else bridge.togglePlay?.();
    return;
  }

  const el = getPlaybackMediaElement();
  if (!el || action !== "play_pause") return;
  if (el.paused) {
    void el.play();
  } else {
    el.pause();
  }
}

function handleTaskbarLike(): void {
  const st = useRuforgeStore.getState();
  const file = st.playingFile;
  if (!file || !isAudioOnlyPath(file.path)) return;

  const key = musicTrackIdentityKey(file, primaryArtist);
  const wasLiked = st.musicLikedKeys.includes(key);
  st.toggleMusicLike(file);

  if (!wasLiked) {
    void runLikeThumbbarAnim();
  } else {
    likeAnimToken += 1;
    pushTaskbarTransportSync();
  }
}

export function setupTaskbarTransportBridge(): () => void {
  if (!isWindowsTauri()) {
    return () => undefined;
  }

  pushTaskbarTransportSync({ force: true });

  const unsubBridge = subscribeMainPlaybackBridge(() => pushTaskbarTransportSync());
  const unsubStore = useRuforgeStore.subscribe(() => pushTaskbarTransportSync());

  const unlistenReadyPromise = listen("ruforge:taskbar-ready", () => {
    pushTaskbarTransportSync({ force: true });
  });

  const unlistenPromise = listen<{ action: TaskbarTransportAction }>(
    "ruforge:taskbar-transport",
    (event) => {
      switch (event.payload.action) {
        case "like":
          handleTaskbarLike();
          return;
        case "prev":
        case "play_pause":
        case "next":
          if (event.payload.action === "prev") noteIslandSkipDir(-1);
          else if (event.payload.action === "next") noteIslandSkipDir(1);
          executeTaskbarTransport(event.payload.action);
          return;
        default:
          break;
      }
    },
  );

  return () => {
    likeAnimToken += 1;
    unsubBridge();
    unsubStore();
    void unlistenReadyPromise.then((unlisten) => unlisten());
    void unlistenPromise.then((unlisten) => unlisten());
  };
}
