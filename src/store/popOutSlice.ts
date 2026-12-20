import type { StateCreator } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { flattenGalleryScanToMediaFiles } from "../galleryScan";
import { bumpCounter } from "../lib/activityLog";
import { isAudioOnlyPath } from "../mediaKind";
import {
  getActiveListenEventId,
  transferListenSession,
} from "../lib/musicListenSession";
import { readPlaybackSpeed } from "../playbackSpeedStorage";
import type { PlayInMiniPayload, PlayInMusicMiniPayload } from "../playerHandoff";
import { writePlaybackPos } from "../playbackStorage";
import {
  buildMusicEffectivePlaylist,
  musicEffectivePlaylistIndex,
} from "../lib/musicHandoffQueue";
import type { PopOutSlice, RuforgeStore } from "./ruforgeStoreTypes";

let popOutMusicInFlight = false;
let popOutVideoInFlight = false;

const MUSIC_MINI_READY_TIMEOUT_MS = 6000;
const VIDEO_MINI_READY_TIMEOUT_MS = 6000;

function waitForMusicMiniReady(): Promise<void> {
  return new Promise((resolve) => {
    let unlisten: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      unlisten?.();
      resolve();
    }, MUSIC_MINI_READY_TIMEOUT_MS);
    void listen("music-mini-ready", () => {
      window.clearTimeout(timer);
      unlisten?.();
      resolve();
    }).then((f) => {
      unlisten = f;
    });
  });
}

function waitForVideoMiniReadyThen(onReady: () => void | Promise<void>): Promise<void> {
  return new Promise((resolve) => {
    let unlisten: (() => void) | null = null;
    const timer = window.setTimeout(() => {
      unlisten?.();
      resolve();
    }, VIDEO_MINI_READY_TIMEOUT_MS);
    void listen("mini-player-ready", () => {
      window.clearTimeout(timer);
      unlisten?.();
      void Promise.resolve(onReady()).finally(() => resolve());
    }).then((f) => {
      unlisten = f;
    });
  });
}

export const createPopOutSlice: StateCreator<
  RuforgeStore,
  [],
  [],
  PopOutSlice
> = (set, get) => ({
  handlePopOut: async (startTime, opts) => {
    if (get().navMode === "music") {
      return get().handlePopOutMusic(startTime, opts);
    }
    if (popOutVideoInFlight) {
      return;
    }
    popOutVideoInFlight = true;
    const { playingFile, activeTab, navMode, volume, isMuted } = get();
    const fileToHandoff = playingFile;
    const canHandoff = !!fileToHandoff && (activeTab === "player" || navMode === "music");
    const t = Math.max(0, startTime ?? 0);
    const paused = opts?.paused ?? false;
    const speed = opts?.playbackSpeed ?? readPlaybackSpeed();
    try {
      if (canHandoff && fileToHandoff) {
        writePlaybackPos(fileToHandoff.path, t);
        const playInMiniPayload: PlayInMiniPayload = {
          file: fileToHandoff,
          startTime: t,
          paused,
          playbackSpeed: speed,
          volume,
          muted: isMuted,
          navMode,
        };

        const existingMini = await WebviewWindow.getByLabel("mini");

        get().setActivityHandoff("video-mini", {
          file: fileToHandoff,
          startTime: t,
          paused,
        });
        set({
          playingFile: null,
          ...(navMode !== "music" ? { activeTab: get().browseTab } : {}),
        });

        const emitHandoff = async () => {
          await emitTo("mini", "play-in-mini", playInMiniPayload);
        };

        await invoke("open_mini_player");
        bumpCounter("feature:mini_player");
        if (existingMini) {
          await emitHandoff();
        } else {
          await waitForVideoMiniReadyThen(emitHandoff);
        }
      } else {
        await invoke("open_mini_player");
        bumpCounter("feature:mini_player");
      }
    } catch (e) {
      console.error(e);
    } finally {
      popOutVideoInFlight = false;
    }
  },

  handlePopOutMusic: async (startTime, opts) => {
    if (popOutMusicInFlight) return;
    popOutMusicInFlight = true;
    const {
      playingFile,
      volume,
      isMuted,
      loopMode,
      entries,
      folderAudioPlaylist,
      musicEndlessExtended,
      musicEndlessFromIndex,
      musicLikedKeys,
      musicShuffleOn,
      musicShuffleBasePlaylist,
      manualQueue,
      playingFromManualQueue,
      manualQueueContextIndex,
    } = get();
    const fileToHandoff = playingFile;
    if (!fileToHandoff) {
      popOutMusicInFlight = false;
      return;
    }
    const t = Math.max(0, startTime ?? 0);
    const paused = opts?.paused ?? false;
    const speed = opts?.playbackSpeed ?? readPlaybackSpeed();

    const queueSnapshot = buildMusicEffectivePlaylist(
      fileToHandoff,
      folderAudioPlaylist,
      entries,
    );
    const foundIndex = musicEffectivePlaylistIndex(queueSnapshot, fileToHandoff);
    const queueIndex = playingFromManualQueue
      ? (manualQueueContextIndex ?? (foundIndex >= 0 ? foundIndex : 0))
      : foundIndex >= 0
        ? foundIndex
        : 0;
    const libraryAudio = flattenGalleryScanToMediaFiles(entries).filter((f) =>
      isAudioOnlyPath(f.path),
    );

    const payload: PlayInMusicMiniPayload = {
      file: fileToHandoff,
      startTime: t,
      paused,
      playbackSpeed: speed,
      volume,
      muted: isMuted,
      queueSnapshot,
      queueIndex,
      loopMode,
      manualQueue: [...manualQueue],
      playingFromManualQueue,
      manualQueueContextIndex,
      listenEventId: null,
      libraryAudio,
      musicEndlessExtended,
      musicEndlessFromIndex,
      musicLikedKeys: [...musicLikedKeys],
      musicShuffleOn,
      musicShuffleBasePlaylist: [...musicShuffleBasePlaylist],
    };

    try {
      const listenEventId = getActiveListenEventId();
      await transferListenSession("music_mini");
      payload.listenEventId = listenEventId;
      writePlaybackPos(fileToHandoff.path, t);

      const existingMini = await WebviewWindow.getByLabel("music-mini");
      const readyWait = existingMini ? null : waitForMusicMiniReady();

      get().setActivityHandoff("music-mini", {
        file: fileToHandoff,
        startTime: t,
        paused,
      });
      set({ playingFile: null });

      await invoke("open_music_mini_player");
      bumpCounter("feature:music_mini");
      if (readyWait) await readyWait;

      await emitTo("music-mini", "play-in-music-mini", payload);
    } catch (e) {
      console.error(e);
    } finally {
      popOutMusicInFlight = false;
    }
  },
});
