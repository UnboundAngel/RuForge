import type { StateCreator } from "zustand";
import {
  LS_MINI_VOLUME,
  readInitialPlayerLoopModeFromLs,
  readInitialPlayerVolumeFromLs,
  writePlayerLoopModeToLs,
} from "./types";
import {
  cycleLoopMode,
  readLoopModeForPath,
  resolveLoopModeForPlay,
  writeLoopModeForPath,
} from "../playbackLoopStorage";
import {
  loadLikedIdentityKeys,
  toggleTrackLike,
} from "../components/music/musicLikedTracks";
import { recordActivity } from "../lib/activityLog";
import {
  closeVideoWatchSession,
  syncVideoWatchSession,
} from "../lib/videoWatchActivity";
import { buildSmartShuffleOrder } from "../components/music/musicSmartShuffle";
import { musicTrackIdentityKey } from "../components/music/musicShelfDedup";
import { primaryArtist } from "../components/music/musicArtist";
import {
  buildShuffledQueueFromBase,
  readMusicShuffleOnFromLs,
  restoreQueueFromBase,
  writeMusicShuffleOnToLs,
} from "../components/music/musicShuffleQueue";
import { isAudioOnlyPath } from "../mediaKind";
import {
  claimMainPlayback,
  closeVideoMiniWindow,
} from "../lib/mainPlaybackClaim";
import {
  readResumeSeconds,
  readStoredPlaybackDuration,
  RESUME_REWIND_SEC,
} from "../playbackStorage";
import {
  clearMusicPlaybackSession,
  writeMusicPlaybackSession,
} from "../lib/musicPlaybackSessionStorage";
import { parkAndStopVideoPlayback } from "../lib/videoPlaybackPark";
import { shuffledCopy } from "../lib/playlistPlayback";
import type { PlaybackSlice, RuforgeStore } from "./ruforgeStoreTypes";
import { tryFlushDeferredScrubBackfill } from "./gallerySlice";

const playerInitVolume = readInitialPlayerVolumeFromLs();
const playerInitLoopMode = readInitialPlayerLoopModeFromLs();
const playerInitMusicShuffle = readMusicShuffleOnFromLs();

export const createPlaybackSlice: StateCreator<
  RuforgeStore,
  [],
  [],
  PlaybackSlice
> = (set, get) => ({
  playingFile: null,
  activityOwner: null,
  activityHandoff: null,
  folderAudioPlaylist: [],
  musicEndlessExtended: false,
  musicEndlessFromIndex: null,
  musicQueueSource: null,
  musicShuffleOn: playerInitMusicShuffle,
  musicShuffleBasePlaylist: [],
  manualQueue: [],
  queueAdds: 0,
  playingFromManualQueue: false,
  manualQueueContextIndex: null,
  musicLikedKeys: loadLikedIdentityKeys(),
  volume: playerInitVolume,
  isMuted: false,
  loopMode: playerInitLoopMode,
  playerResumeAt: null,
  parkedVideoFile: null,
  parkedVideoAt: null,
  musicPlayerResume: null,

  setPlayingFile: (playingFile) => {
    const prev = get().playingFile;
    const sessionMode = readInitialPlayerLoopModeFromLs();
    const loopMode = playingFile
      ? resolveLoopModeForPlay(readLoopModeForPath(playingFile.path), sessionMode)
      : sessionMode;
    if (loopMode !== sessionMode) {
      writePlayerLoopModeToLs(loopMode);
    }

    if (
      playingFile &&
      prev &&
      !isAudioOnlyPath(prev.path) &&
      isAudioOnlyPath(playingFile.path)
    ) {
      const parkedAt = parkAndStopVideoPlayback(prev);
      claimMainPlayback();
      // Park video without closing the watch session; resume restores the same item.
      set({
        playingFile,
        loopMode,
        activityOwner: null,
        activityHandoff: null,
        parkedVideoFile: prev,
        parkedVideoAt: parkedAt,
      });
      return;
    }

    if (playingFile) {
      claimMainPlayback();
      const { parkedVideoFile, parkedVideoAt } = get();
      const restoreParkedVideo =
        !isAudioOnlyPath(playingFile.path) &&
        parkedVideoFile?.path === playingFile.path;
      if (isAudioOnlyPath(playingFile.path) && !get().musicPlayerResume) {
        writeMusicPlaybackSession({
          path: playingFile.path,
          paused: true,
          currentTime: 0,
        });
      }
      set({
        playingFile,
        loopMode,
        activityOwner: null,
        activityHandoff: null,
        ...(restoreParkedVideo
          ? {
              playerResumeAt: parkedVideoAt ?? null,
              parkedVideoFile: null,
              parkedVideoAt: null,
            }
          : !isAudioOnlyPath(playingFile.path)
            ? { parkedVideoFile: null, parkedVideoAt: null }
            : {}),
      });
      if (!isAudioOnlyPath(playingFile.path)) {
        syncVideoWatchSession(
          playingFile,
          "main",
          prev && prev.path !== playingFile.path ? "switched" : "switched",
        );
      } else if (prev && !isAudioOnlyPath(prev.path)) {
        closeVideoWatchSession("switched");
      }
    } else {
      if (prev && !isAudioOnlyPath(prev.path)) {
        closeVideoWatchSession("closed");
      }
      clearMusicPlaybackSession();
      set({ playingFile });
      tryFlushDeferredScrubBackfill(get);
    }
  },
  setActivityHandoff: (owner, snapshot) => {
    set({ activityOwner: owner, activityHandoff: { ...snapshot, syncedAt: Date.now() } });
  },
  syncActivityHandoff: (surface, snapshot) => {
    if (get().activityOwner !== surface) return;
    set({ activityHandoff: { ...snapshot, syncedAt: Date.now() } });
  },
  clearActivityHandoff: () => {
    set({ activityOwner: null, activityHandoff: null });
  },
  clearPlayerResumeAt: () => set({ playerResumeAt: null }),
  clearMusicPlayerResume: () => set({ musicPlayerResume: null }),
  setFolderAudioPlaylist: (folderAudioPlaylist) =>
    set({
      folderAudioPlaylist,
      musicEndlessExtended: false,
      musicEndlessFromIndex: null,
    }),
  setMusicQueueSource: (musicQueueSource) => set({ musicQueueSource }),
  applyMusicEndlessAdvance: (folderAudioPlaylist, endlessFromIndex) =>
    set((s) => ({
      folderAudioPlaylist,
      musicEndlessExtended: true,
      musicEndlessFromIndex: s.musicEndlessFromIndex ?? endlessFromIndex,
    })),

  enqueueManualQueue: (path) => {
    const { manualQueue } = get();
    if (manualQueue.includes(path)) return;
    set((s) => ({ manualQueue: [...manualQueue, path], queueAdds: s.queueAdds + 1 }));
  },
  removeManualQueue: (path) => {
    set((s) => ({ manualQueue: s.manualQueue.filter((p) => p !== path) }));
  },
  setManualQueueOrder: (paths, added = false) => {
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const p of paths) {
      if (seen.has(p)) continue;
      seen.add(p);
      deduped.push(p);
    }
    set((s) => ({ manualQueue: deduped, queueAdds: s.queueAdds + (added ? 1 : 0) }));
  },
  clearManualQueue: () => set({ manualQueue: [] }),
  applyManualQueueAdvance: (contextIndex) => {
    set((s) => ({
      manualQueue: s.manualQueue.slice(1),
      playingFromManualQueue: true,
      manualQueueContextIndex: contextIndex,
    }));
  },
  clearManualQueuePlayingState: () => {
    set({ playingFromManualQueue: false, manualQueueContextIndex: null });
  },

  toggleMusicLike: (file) => {
    const liked = toggleTrackLike(file);
    const identityKey = musicTrackIdentityKey(file, primaryArtist);
    recordActivity({
      kind: liked ? "music_liked" : "music_unliked",
      identityKey,
    });
    set({ musicLikedKeys: loadLikedIdentityKeys() });
  },

  setVolume: (volume) => {
    localStorage.setItem(LS_MINI_VOLUME, volume.toString());
    set({ volume });
  },

  setMuted: (isMuted) => {
    const { volume } = get();
    localStorage.setItem(LS_MINI_VOLUME, volume.toString());
    set({ isMuted });
  },

  setLoopMode: (loopMode) => {
    const { playingFile } = get();
    if (playingFile) writeLoopModeForPath(playingFile.path, loopMode);
    if (loopMode !== "one") {
      writePlayerLoopModeToLs(loopMode);
    }
    set({ loopMode });
  },
  cycleLoopMode: () => {
    get().setLoopMode(cycleLoopMode(get().loopMode));
  },

  setMusicShuffleOn: (on) => {
    writeMusicShuffleOnToLs(on);
    const {
      playingFile,
      folderAudioPlaylist,
      musicShuffleBasePlaylist,
      musicLikedKeys,
    } = get();

    if (!on) {
      const restored = restoreQueueFromBase(musicShuffleBasePlaylist, playingFile);
      set({
        musicShuffleOn: false,
        ...(restored ? { folderAudioPlaylist: restored } : {}),
      });
      return;
    }

    const base =
      musicShuffleBasePlaylist.length > 0
        ? musicShuffleBasePlaylist
        : folderAudioPlaylist;
    if (!playingFile || base.length <= 1) {
      set({
        musicShuffleOn: true,
        musicShuffleBasePlaylist: base,
      });
      return;
    }

    set({
      musicShuffleOn: true,
      musicShuffleBasePlaylist: base,
      folderAudioPlaylist: buildShuffledQueueFromBase({
        base,
        current: playingFile,
        likedKeys: musicLikedKeys,
      }),
    });
  },

  toggleMusicShuffle: () => {
    get().setMusicShuffleOn(!get().musicShuffleOn);
  },

  stopPlayback: () => {
    claimMainPlayback();
    clearMusicPlaybackSession();
    set({
      playingFile: null,
      musicQueueSource: null,
      musicShuffleBasePlaylist: [],
      musicPlayerResume: null,
      activityOwner: null,
      activityHandoff: null,
      parkedVideoFile: null,
      parkedVideoAt: null,
    });
    tryFlushDeferredScrubBackfill(get);
  },

  handlePlayFile: async (file, playlist, source = null) => {
    await closeVideoMiniWindow();

    const prev = get().playingFile;
    const videoResumeAt = !isAudioOnlyPath(file.path)
      ? readResumeSeconds(
          file.path,
          file.duration > 0 ? file.duration : readStoredPlaybackDuration(file.path),
          { rewindSeconds: RESUME_REWIND_SEC },
        )
      : 0;
    if (playlist !== undefined) {
      set({
        folderAudioPlaylist: playlist,
        musicEndlessExtended: false,
        musicEndlessFromIndex: null,
        musicQueueSource: source ?? null,
        activeTab: "player",
        playerResumeAt: videoResumeAt > 0 ? videoResumeAt : null,
      });
    } else {
      set({
        musicQueueSource: source ?? null,
        activeTab: "player",
        playerResumeAt: videoResumeAt > 0 ? videoResumeAt : null,
      });
    }
    get().clearMusicPlayerResume();
    get().setPlayingFile(file);

    if (prev?.path !== file.path) {
      get().notify(`Now playing: ${file.name}`);
    }
  },

  playMusicQueue: (file, playlist, source, opts) => {
    claimMainPlayback();
    const sessionMode = readInitialPlayerLoopModeFromLs();
    const loopMode = resolveLoopModeForPlay(
      readLoopModeForPath(file.path),
      sessionMode,
    );
    if (loopMode !== sessionMode) {
      writePlayerLoopModeToLs(loopMode);
    }

    let musicShuffleOn = get().musicShuffleOn;
    if (opts?.shuffle === true) {
      musicShuffleOn = true;
      writeMusicShuffleOnToLs(true);
    } else if (opts?.shuffle === false) {
      musicShuffleOn = false;
      writeMusicShuffleOnToLs(false);
    }

    const base = [...playlist];
    let queue = base;
    if (musicShuffleOn && base.length > 1) {
      queue = buildShuffledQueueFromBase({
        base,
        current: file,
        likedKeys: get().musicLikedKeys,
      });
    }

    set({
      folderAudioPlaylist: queue,
      musicEndlessExtended: false,
      musicEndlessFromIndex: null,
      musicQueueSource: source,
      musicShuffleOn,
      musicShuffleBasePlaylist: base,
      playingFile: file,
      loopMode,
      musicPlayerResume: null,
      activityOwner: null,
      activityHandoff: null,
      playerResumeAt: null,
    });
    writeMusicPlaybackSession({
      path: file.path,
      paused: true,
      currentTime: 0,
    });
  },

  handlePlayFolderNeighbor: (file, opts) => {
    get().clearMusicPlayerResume();
    if (opts?.clearSessionLoop) {
      writePlayerLoopModeToLs("off");
    }
    get().setPlayingFile(file);
  },

  handlePlayPlaylist: (files, shuffle = false, source = null) => {
    if (files.length === 0) return;
    get().clearMusicPlayerResume();
    const base = [...files];
    let queue = base;
    let musicShuffleOn = get().musicShuffleOn;
    const isMusic = get().navMode === "music";
    if (shuffle) {
      if (isMusic) {
        musicShuffleOn = true;
        writeMusicShuffleOnToLs(true);
        queue = buildSmartShuffleOrder({
          pool: files,
          likedKeys: get().musicLikedKeys,
          seed: Date.now() & 0xffffffff,
        });
      } else {
        queue = shuffledCopy(files);
      }
    } else if (isMusic && musicShuffleOn && files.length > 1) {
      queue = buildSmartShuffleOrder({
        pool: files,
        likedKeys: get().musicLikedKeys,
        seed: Date.now() & 0xffffffff,
      });
    }
    set({
      folderAudioPlaylist: queue,
      musicEndlessExtended: false,
      musicEndlessFromIndex: null,
      musicQueueSource: source ?? null,
      musicShuffleOn,
      musicShuffleBasePlaylist: base,
      activeTab: "player",
    });
    get().setPlayingFile(queue[0]!);
    get().notify(
      shuffle || (isMusic && musicShuffleOn)
        ? `Shuffling ${files.length} items`
        : `Playing ${files.length} items`,
    );
  },
});
