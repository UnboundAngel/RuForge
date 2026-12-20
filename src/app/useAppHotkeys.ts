import { useEffect, type RefObject } from "react";
import { GAMES_GO_HOTKEY_ID } from "@games";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { NavMode } from "@/store/types";
import type { HotkeyActionId } from "@/lib/hotkeys";
import { matchHotkeyEvent } from "@/hooks/useHotkeys";

const APP_HOTKEY_ACTIONS = ["app.openSettings", "app.openShortcuts", "app.switchMode"] as const;
const LIBRARY_HOTKEY_ACTIONS = [
  "library.goVideos",
  "library.goYoutube",
  "library.toggleDownloader",
  "library.search",
  "library.toggleSidebar",
] as const;

export function useAppHotkeys(
  navMode: NavMode,
  shellBlocked: boolean,
  miniKind: "video" | "music" | null,
  searchInputRef: RefObject<HTMLInputElement | null>,
) {
  const setActiveTab = useRuforgeStore((s) => s.setActiveTab);
  const cycleNavMode = useRuforgeStore((s) => s.cycleNavMode);
  const openSettings = useRuforgeStore((s) => s.openSettings);
  const closeSettings = useRuforgeStore((s) => s.closeSettings);
  const openDownloader = useRuforgeStore((s) => s.openDownloader);
  const closeDownloader = useRuforgeStore((s) => s.closeDownloader);
  const setIsSearchExpanded = useRuforgeStore((s) => s.setIsSearchExpanded);

  useEffect(() => {
    if (shellBlocked || miniKind !== null) return;
    const ids: HotkeyActionId[] =
      navMode === "music"
        ? [...APP_HOTKEY_ACTIONS]
        : [...APP_HOTKEY_ACTIONS, ...LIBRARY_HOTKEY_ACTIONS, ...(GAMES_GO_HOTKEY_ID ? [GAMES_GO_HOTKEY_ID] : [])];
    const onKey = (event: KeyboardEvent) => {
      const action = matchHotkeyEvent(event, ids);
      if (!action) return;
      event.preventDefault();
      const st = useRuforgeStore.getState();
      switch (action) {
        case "app.openSettings":
          if (st.settingsOpen) closeSettings();
          else openSettings();
          break;
        case "app.openShortcuts":
          if (st.settingsOpen && st.settingsTab === "shortcuts") {
            closeSettings();
          } else {
            st.setSettingsTab("shortcuts");
            openSettings();
          }
          break;
        case "app.switchMode":
          cycleNavMode();
          break;
        case "library.goVideos":
          setActiveTab("media");
          break;
        case "library.goYoutube":
          setActiveTab("explorer");
          break;
        case "library.toggleDownloader":
          if (st.downloaderOpen) closeDownloader();
          else openDownloader();
          break;
        case "library.search":
          if (st.activeTab !== "media" || st.settingsOpen || st.downloaderOpen) {
            setActiveTab("media");
          }
          if (st.isSearchExpanded) searchInputRef.current?.focus();
          else setIsSearchExpanded(true);
          break;
        case "library.toggleSidebar":
          st.toggleSidebar();
          break;
        default:
          if (action === GAMES_GO_HOTKEY_ID) setActiveTab("games");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    navMode,
    shellBlocked,
    miniKind,
    openDownloader,
    closeDownloader,
    openSettings,
    closeSettings,
    cycleNavMode,
    setActiveTab,
    setIsSearchExpanded,
    searchInputRef,
  ]);
}
