import { useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { WebviewWindow } from "@tauri-apps/api/webviewWindow";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { isDebugCategoryEnabled } from "@/debug/debugCategories";
import { filterTrustedMediaPaths, resolveTrustedMediaFile } from "@/lib/trustedMediaFile";
import { stageHandoffListenEventId } from "@/lib/musicListenSession";
import { loopModeFromHandoff, type SendToMainPayload, type SendToMusicMainPayload } from "@/playerHandoff";
import type { MediaFile } from "@/types";
import { initialMiniKind } from "./miniKind";

/** Mini-player "send to main" handoffs and the system tray "Show" event. */
export function useWindowHandoffs() {
  // Send-to-main handoff from video miniplayer
  useEffect(() => {
    if (initialMiniKind() !== null) return;
    const unlistenHandoff = listen<SendToMainPayload | MediaFile>("send-to-main", async (event) => {
      const raw = event.payload;
      const payload: SendToMainPayload =
        raw && typeof raw === "object" && "currentTime" in raw
          ? (raw as SendToMainPayload)
          : {
              file: raw as MediaFile,
              currentTime: 0,
              paused: false,
            };
      const file = resolveTrustedMediaFile(payload.file);
      if (!file) return;
      const st = useRuforgeStore.getState();
      if (typeof payload.volume === "number") st.setVolume(payload.volume);
      if (typeof payload.muted === "boolean") st.setMuted(payload.muted);
      st.setMusicQueueSource(null);
      st.setPlayingFile(file);
      st.setActiveTab("player");
      useRuforgeStore.setState({ playerResumeAt: Math.max(0, Number(payload.currentTime) || 0) });
      st.notify(`Now playing: ${file.name}`);
      const focusMain = async () => {
        const main = await WebviewWindow.getByLabel("main");
        await main?.setFocus().catch(() => {});
      };
      await focusMain();
      window.setTimeout(() => void focusMain(), 120);
    });
    return () => {
      void unlistenHandoff.then((f) => f());
    };
  }, []);

  // Send-to-music-main handoff from music miniplayer
  useEffect(() => {
    const unlisten = listen<SendToMusicMainPayload>("send-to-music-main", async (event) => {
      const payload = event.payload;
      const file = resolveTrustedMediaFile(payload?.file);
      if (!file) return;
      if (typeof payload.listenEventId === "string") {
        stageHandoffListenEventId(payload.listenEventId);
      }
      const st = useRuforgeStore.getState();
      if (typeof payload.volume === "number") st.setVolume(payload.volume);
      if (typeof payload.muted === "boolean") st.setMuted(payload.muted);
      if (payload.loopMode !== undefined || typeof payload.isLooping === "boolean") {
        st.setLoopMode(loopModeFromHandoff(payload));
      }
      useRuforgeStore.setState({
        musicPlayerResume: {
          currentTime: Math.max(0, Number(payload.currentTime) || 0),
          paused: payload.paused,
          playbackSpeed: payload.playbackSpeed ?? 1,
        },
        ...(payload.manualQueue !== undefined
          ? { manualQueue: filterTrustedMediaPaths(payload.manualQueue) }
          : {}),
        ...(payload.playingFromManualQueue !== undefined
          ? { playingFromManualQueue: payload.playingFromManualQueue }
          : {}),
        ...(payload.manualQueueContextIndex !== undefined
          ? { manualQueueContextIndex: payload.manualQueueContextIndex }
          : {}),
      });
      st.setPlayingFile(file);
      const main = await WebviewWindow.getByLabel("main");
      await main?.setFocus().catch(() => {});
      window.setTimeout(() => void main?.setFocus().catch(() => {}), 120);
    });
    return () => {
      void unlisten.then((f) => f());
    };
  }, []);

  // System tray "Show": event name must match `TRAY_SHOW_MAIN_EVENT` in `src-tauri/src/tray.rs`.
  // Uses the official JS `WebviewWindow` APIs (`unminimize` / `show` / `setFocus`), same layer as
  // https://v2.tauri.app/learn/system-tray/ (JS menu `action` / window helpers).
  // Tray debug lines go to the terminal via `tray_front_debug` when app.tray-debug is enabled.
  useEffect(() => {
    const trayDbg = (line: string) => {
      const enabled = new Set(useRuforgeStore.getState().settings.debugLogEnabledCategories);
      if (!isDebugCategoryEnabled(enabled, "app.tray-debug")) return;
      void invoke("tray_front_debug", { line }).catch(() => {});
    };
    const unlistenTrayShow = listen("ruforge:tray-show-main", async () => {
      await trayDbg("App(main): listen fired for ruforge:tray-show-main");
      const main = await WebviewWindow.getByLabel("main");
      if (!main) {
        await trayDbg("App(main): WebviewWindow.getByLabel('main') returned null");
        return;
      }
      await trayDbg("App(main): got WebviewWindow label=main");
      const raise = async (pass: string) => {
        try {
          await main.unminimize();
          await trayDbg(`App(main): ${pass} unminimize ok`);
        } catch (e) {
          await trayDbg(`App(main): ${pass} unminimize err: ${String(e)}`);
        }
        try {
          await main.show();
          await trayDbg(`App(main): ${pass} show ok`);
        } catch (e) {
          await trayDbg(`App(main): ${pass} show err: ${String(e)}`);
        }
        try {
          await main.setFocus();
          await trayDbg(`App(main): ${pass} setFocus ok`);
        } catch (e) {
          await trayDbg(`App(main): ${pass} setFocus err: ${String(e)}`);
        }
      };
      await raise("pass1");
      window.setTimeout(() => void raise("pass2"), 120);
    });
    return () => {
      void unlistenTrayShow.then((f) => f());
    };
  }, []);
}
