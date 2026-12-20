import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import {
  getAudioOutputDeviceId,
  getCachedAudioOutputDevices,
  listAudioOutputDevices,
  subscribeAudioOutputDeviceId,
  subscribeCachedAudioOutputDevices,
} from "@/audioOutputDevices";
import type { IslandNotice } from "@/components/island/IslandNoticeContent";
import { useCurrentActivity } from "@/hooks/useCurrentActivity";
import { readMainWindowState, type MainWindowState } from "@/hooks/desktopIslandWindowState";
import {
  attachSkipDirForTrackChange,
  buildMusicSnapshot,
  emptyContent,
} from "@/hooks/desktopIslandSnapshot";
import {
  applyDesktopIslandControl,
  listenDesktopIslandControl,
  MAIN_HIDDEN_EVENT,
  pushDesktopIslandState,
  type DesktopIslandStatePayload,
} from "@/lib/desktopIslandBridge";
import { bumpCounter } from "@/lib/activityLog";
import {
  getIslandWaveformLevels,
  setIslandWaveformBackgroundPump,
  subscribeIslandWaveformLevels,
} from "@/lib/islandWaveformLevels";
import { subscribeMainPlaybackBridge } from "@/lib/mainPlaybackBridge";
import { buildIslandDownload, countActiveIslandJobs } from "@/lib/islandDownload";
import {
  endIslandDoneStreak,
  getIslandDoneStreak,
  islandDoneLeft,
  subscribeIslandDownloadDone,
  type IslandDoneStreak,
} from "@/lib/islandDownloadDone";
import type { DownloadJob } from "@/downloadQueue";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { DESKTOP_ISLAND_NOTICE_EVENT, type DesktopIslandNoticePayload } from "@/systemNotify";
import { islandAvatarSrc, subscribeIslandAvatars } from "@/watchlist/islandAvatars";
import { buildIslandWatchlist } from "@/watchlist/islandWatchlist";
import { createIslandWatchlistHold } from "@/watchlist/islandWatchlistHold";
import { clearIslandBatch, useWatchlistStore } from "@/watchlist/watchlistStore";

const TELEMETRY_MIN_MS = 100;
const NOTICE_MS = 4500;
const FOREGROUND_POLL_MS = 1000;
/** Matches the overlay's spring-down plus fade in `IslandOverlayApp`. */
const ISLAND_OVERLAY_EXIT_MS = 520;

/**
 * Drives the top-of-screen desktop island. Music shows while main is minimized or
 * tray-hidden (mini ownership suppresses it). Downloads and background notices show
 * whenever main is not focused, and ride along as a ring when music is up.
 */
export function useDesktopIslandOverlay(enabled: boolean, showIdle = false) {
  const activity = useCurrentActivity();
  const volume = useRuforgeStore((s) => s.volume);
  const isMuted = useRuforgeStore((s) => s.isMuted);
  const loopMode = useRuforgeStore((s) => s.loopMode);
  const downloadJobs = useRuforgeStore((s) => s.downloadJobs);
  const audioOutputDeviceId = useSyncExternalStore(
    subscribeAudioOutputDeviceId,
    getAudioOutputDeviceId,
    getAudioOutputDeviceId,
  );
  const audioOutputDevices = useSyncExternalStore(
    subscribeCachedAudioOutputDevices,
    getCachedAudioOutputDevices,
    getCachedAudioOutputDevices,
  );
  const settingsAccent = useRuforgeStore((s) =>
    typeof s.settings.accentColor === "string" ? s.settings.accentColor : "#EDCF9B",
  );
  const navMode: DesktopIslandStatePayload["navMode"] = useRuforgeStore((s) =>
    s.navMode === "music" ? "music" : "media",
  );

  const windowRef = useRef<MainWindowState>({ away: false, focused: true });
  const noticeRef = useRef<IslandNotice | null>(null);
  const syncRef = useRef<() => void>(() => {});
  const [watchHold] = useState(() => createIslandWatchlistHold(() => syncRef.current()));

  const inputsRef = useRef({
    activity,
    volume,
    isMuted,
    loopMode,
    downloadJobs,
    audioOutputDeviceId,
    audioOutputDevices,
    settingsAccent,
    navMode,
    showIdle,
  });
  inputsRef.current = {
    showIdle,
    activity,
    volume,
    isMuted,
    loopMode,
    downloadJobs,
    audioOutputDeviceId,
    audioOutputDevices,
    settingsAccent,
    navMode,
  };

  useEffect(() => {
    if (!enabled) return;
    const unlisten = listenDesktopIslandControl((control) => {
      if (control.type === "watchlistHold") {
        watchHold.setHeld(control.held);
        return;
      }
      applyDesktopIslandControl(control);
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;

    let cancelled = false;
    let shown = false;
    let musicShown = false;
    let pushTimer: ReturnType<typeof setTimeout> | null = null;
    let noticeTimer: ReturnType<typeof setTimeout> | null = null;
    let doneTimer: ReturnType<typeof setTimeout> | null = null;
    let hideWindowTimer: ReturnType<typeof setTimeout> | null = null;
    let lastPushAt = 0;
    let pending: DesktopIslandStatePayload | null = null;
    let unsubWave: (() => void) | null = null;

    // Any subscriber keeps the analyser loop running, so only hold one while music is on the desktop pill.
    const setMusicShown = (next: boolean) => {
      if (next === musicShown) return;
      musicShown = next;
      setIslandWaveformBackgroundPump(next);
      if (next) {
        unsubWave = subscribeIslandWaveformLevels(() => {
          if (musicShown) sync();
        });
        void listAudioOutputDevices({ unlock: true });
      } else {
        unsubWave?.();
        unsubWave = null;
      }
    };
    const lastPushedTrackKeyRef = { current: null as string | null };

    const pushNow = (payload: DesktopIslandStatePayload) => {
      lastPushAt = Date.now();
      pending = null;
      void pushDesktopIslandState(payload).catch(() => {});
    };

    const queuePush = (payload: DesktopIslandStatePayload) => {
      // Keep the newest payload; preserve skipDir from an earlier track-change packet.
      if (
        pending?.skipDir != null &&
        pending.content.trackKey === payload.content.trackKey &&
        payload.skipDir == null
      ) {
        pending = { ...payload, skipDir: pending.skipDir };
      } else {
        pending = payload;
      }
      const now = Date.now();
      if (now - lastPushAt >= TELEMETRY_MIN_MS) {
        pushNow(pending);
        return;
      }
      if (pushTimer != null) return;
      pushTimer = setTimeout(() => {
        pushTimer = null;
        if (!cancelled && pending) pushNow(pending);
      }, TELEMETRY_MIN_MS - (now - lastPushAt));
    };

    const hide = (immediate = false) => {
      if (!shown) return;
      shown = false;
      setMusicShown(false);
      pending = null;
      // The overlay keeps its last frame while hidden; blank it so the next show doesn't replay a stale notice.
      void pushDesktopIslandState({
        content: emptyContent(inputsRef.current.settingsAccent),
        renderState: "idle",
        filePath: null,
        waveformLevels: [],
        download: null,
        notice: null,
        watchlist: null,
        navMode: inputsRef.current.navMode,
      }).catch(() => {});
      if (hideWindowTimer != null) clearTimeout(hideWindowTimer);
      if (immediate) {
        hideWindowTimer = null;
        void invoke("hide_island_overlay").catch(() => {});
        return;
      }
      // The overlay springs the pill down and fades it out first; hiding the window now would cut that off.
      hideWindowTimer = setTimeout(() => {
        hideWindowTimer = null;
        if (!shown) void invoke("hide_island_overlay").catch(() => {});
      }, ISLAND_OVERLAY_EXIT_MS);
    };

    // Re-syncs when the finished song's hold runs out; once the queue is empty too, the run is over.
    // Sync runs per waveform frame, so this only does work when the streak or the queue changed.
    let settledStreak: IslandDoneStreak | null = null;
    let settledJobs: readonly DownloadJob[] | null = null;
    const scheduleDoneSettle = (jobs: readonly DownloadJob[], now: number) => {
      const streak = getIslandDoneStreak();
      if (streak === settledStreak && jobs === settledJobs) return;
      settledStreak = streak;
      settledJobs = jobs;
      if (doneTimer != null) clearTimeout(doneTimer);
      doneTimer = null;
      if (!streak) return;
      const active = countActiveIslandJobs(jobs);
      const left = islandDoneLeft(streak, active, now);
      if (left > 0) {
        doneTimer = setTimeout(() => {
          doneTimer = null;
          settledStreak = null;
          sync();
        }, left);
      } else if (active === 0) {
        endIslandDoneStreak();
      }
    };

    const sync = () => {
      if (cancelled) return;
      const i = inputsRef.current;
      const { away, focused } = windowRef.current;
      const music = away
        ? buildMusicSnapshot(
            i.activity,
            i.settingsAccent,
            i.volume,
            i.isMuted,
            i.loopMode,
            i.audioOutputDeviceId,
            i.audioOutputDevices,
          )
        : null;
      const now = Date.now();
      scheduleDoneSettle(i.downloadJobs, now);
      const download = focused ? null : buildIslandDownload(i.downloadJobs, getIslandDoneStreak(), now);
      const notice = focused ? null : noticeRef.current;
      const batch = useWatchlistStore.getState();
      const watchlist = focused ? null : buildIslandWatchlist(batch, islandAvatarSrc, now, watchHold.keepUntil());
      watchHold.schedule(batch.islandBatchAt, now, Boolean(watchlist));

      const idle = i.showIdle && !focused && !music && !download && !notice && !watchlist;
      if (!music && !download && !notice && !watchlist && !idle) {
        hide();
        return;
      }

      const payload = attachSkipDirForTrackChange(
        {
          content: music?.content ?? emptyContent(i.settingsAccent),
          renderState: music?.renderState ?? "idle",
          filePath: music?.filePath ?? null,
          waveformLevels: music ? getIslandWaveformLevels() : [],
          download,
          notice,
          watchlist,
          navMode: i.navMode,
          idle: idle || undefined,
        },
        lastPushedTrackKeyRef,
      );

      setMusicShown(Boolean(music));
      if (!shown) {
        shown = true;
        if (hideWindowTimer != null) {
          clearTimeout(hideWindowTimer);
          hideWindowTimer = null;
        }
        void invoke("show_island_overlay")
          .then(() => {
            bumpCounter("feature:island");
            pushNow(payload);
          })
          .catch(() => {});
        return;
      }
      queuePush(payload);
    };
    syncRef.current = sync;

    const refreshWindow = async () => {
      windowRef.current = await readMainWindowState();
      // Back in the app the bell and shelf carry these; a stale batch would replay on the next minimize.
      if (windowRef.current.focused) {
        clearIslandBatch();
        endIslandDoneStreak();
      }
      sync();
    };

    void refreshWindow();

    const win = getCurrentWindow();
    const unlistenResize = win.onResized(() => void refreshWindow());
    const unlistenFocus = win.onFocusChanged(() => void refreshWindow());
    const unlistenHidden = listen(MAIN_HIDDEN_EVENT, () => {
      windowRef.current = { away: true, focused: false };
      sync();
      window.setTimeout(() => void refreshWindow(), 50);
    });
    const unlistenTrayShow = listen("ruforge:tray-show-main", () => {
      windowRef.current = { away: false, focused: true };
      sync();
      window.setTimeout(() => void refreshWindow(), 50);
    });
    const unlistenNotice = listen<DesktopIslandNoticePayload>(DESKTOP_ISLAND_NOTICE_EVENT, (e) => {
      const p = e.payload;
      if (!p?.message) return;
      noticeRef.current = { id: Date.now(), message: p.message, type: p.kind };
      if (noticeTimer != null) clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => {
        noticeTimer = null;
        noticeRef.current = null;
        sync();
      }, NOTICE_MS);
      void refreshWindow();
    });

    const unsubBridge = subscribeMainPlaybackBridge(sync);
    const unsubWatchlist = useWatchlistStore.subscribe(sync);
    const unsubAvatars = subscribeIslandAvatars(sync);
    const unsubDone = subscribeIslandDownloadDone(sync);
    const onVis = () => void refreshWindow();
    document.addEventListener("visibilitychange", onVis);
    // Focus moving from the Explorer webview or an overlay window to another app fires nothing on main.
    // Also polls while a session is live, so a pill dropped by a transient gap comes back on its own.
    const foregroundPoll = window.setInterval(() => {
      const i = inputsRef.current;
      if (shown || i.showIdle || i.activity.hasSession || buildIslandDownload(i.downloadJobs)) void refreshWindow();
    }, FOREGROUND_POLL_MS);

    return () => {
      cancelled = true;
      syncRef.current = () => {};
      if (pushTimer != null) clearTimeout(pushTimer);
      if (noticeTimer != null) clearTimeout(noticeTimer);
      if (doneTimer != null) clearTimeout(doneTimer);
      watchHold.dispose();
      noticeRef.current = null;
      document.removeEventListener("visibilitychange", onVis);
      window.clearInterval(foregroundPoll);
      unsubBridge();
      unsubWatchlist();
      unsubAvatars();
      unsubDone();
      for (const un of [unlistenResize, unlistenFocus, unlistenHidden, unlistenTrayShow, unlistenNotice]) {
        void un.then((fn) => fn());
      }
      // A hide waiting on the exit animation dies with its timer, so send it now.
      if (hideWindowTimer != null) void invoke("hide_island_overlay").catch(() => {});
      if (hideWindowTimer != null) clearTimeout(hideWindowTimer);
      hide(true);
      setMusicShown(false);
    };
  }, [enabled]);

  useEffect(() => {
    syncRef.current();
  }, [
    activity,
    settingsAccent,
    navMode,
    showIdle,
    volume,
    isMuted,
    loopMode,
    downloadJobs,
    audioOutputDeviceId,
    audioOutputDevices,
  ]);
}
