import { useState, useEffect } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { setMiniWindowFocused } from "@/appWindowFocus";
import { emitVideoMiniTeardown } from "@/lib/mainPlaybackClaim";
import { installHotkeyStorageSync } from "@/hooks/useHotkeys";
import { hydratePlatformDefaultPaths } from "@/platformPaths";
import { loadMergedSettings, type RuforgeSettings } from "@/store/types";
import { syncRuforgeAccentCss, syncRuforgeVideoPalette } from "@/accentCss";

export function useMiniShell() {
  const [defaultAccent, setDefaultAccent] = useState("#EDCF9B");

  const [settings, setSettings] = useState<RuforgeSettings>(() => loadMergedSettings());

  useEffect(() => {
    installHotkeyStorageSync();
    const refresh = () => setSettings(loadMergedSettings());
    const onStorage = (e: StorageEvent) => {
      if (e.key === "ruforge-settings") refresh();
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  useEffect(() => {
    try {
      const hex =
        typeof settings.accentColor === "string" ? settings.accentColor : "#EDCF9B";
      setDefaultAccent(hex);
      syncRuforgeAccentCss(hex);
    } catch {
      syncRuforgeAccentCss("#EDCF9B");
    }
  }, [settings.accentColor]);

  useEffect(() => {
    const unlisten = getCurrentWindow().onCloseRequested(() => {
      emitVideoMiniTeardown();
    });
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    // Transparent window requires transparent ancestors so clip-path corners show desktop.
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    const root = document.getElementById("root");
    if (root) root.style.background = "transparent";
  }, []);

  useEffect(() => {
    void hydratePlatformDefaultPaths();
  }, []);

  useEffect(() => {
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
    };
    document.addEventListener("dragover", onDragOver, { passive: false });
    return () => document.removeEventListener("dragover", onDragOver);
  }, []);

  const [miniNavMode, setMiniNavMode] = useState<string>(
    () => localStorage.getItem("ruforge-nav-mode") ?? "default",
  );
  useEffect(() => {
    syncRuforgeVideoPalette(miniNavMode !== "music" && settings.legacyVideoColors === true);
  }, [miniNavMode, settings.legacyVideoColors]);

  const [, setIsFocused] = useState(true);

  useEffect(() => {
    const win = getCurrentWindow();

    const onBlur = () => {
      setIsFocused(false);
      setMiniWindowFocused(false);
    };
    const onFocus = () => {
      setIsFocused(true);
      setMiniWindowFocused(true);
    };

    window.addEventListener("focus", onFocus);
    window.addEventListener("blur", onBlur);

    const unlistenFocus = win.onFocusChanged(({ payload: focused }) => {
      setIsFocused(focused);
      setMiniWindowFocused(focused);
    });
    void win.isFocused().then((f) => setMiniWindowFocused(f));

    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("blur", onBlur);
      void unlistenFocus.then(f => f());
    };
  }, []);

  return { settings, setSettings, defaultAccent, miniNavMode, setMiniNavMode };
}
