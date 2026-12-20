import { useEffect, type Dispatch, type SetStateAction } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { matchHotkeyEvent } from "@/hooks/useHotkeys";
import { useMusicAddToLastHotkey } from "../useMusicAddToLastHotkey";

const MUSIC_SHELL_HOTKEYS = ["music.toggleNav", "music.newPlaylist", "music.goHome", "music.goExplore", "music.goLibrary"] as const;

export function useMusicShellHotkeys(
  setNavCollapsed: Dispatch<SetStateAction<boolean>>,
  resyncExploreWebview: () => void,
) {
  const setMusicView = useRuforgeStore((s) => s.setMusicView);
  const createMusicPlaylist = useRuforgeStore((s) => s.createMusicPlaylist);
  const openMusicPlaylist = useRuforgeStore((s) => s.openMusicPlaylist);
  useMusicAddToLastHotkey();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = matchHotkeyEvent(e, MUSIC_SHELL_HOTKEYS);
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      switch (action) {
        case "music.toggleNav":
          setNavCollapsed((c) => !c);
          resyncExploreWebview();
          break;
        case "music.newPlaylist":
          openMusicPlaylist(createMusicPlaylist());
          break;
        case "music.goHome":
          setMusicView("home");
          break;
        case "music.goExplore":
          setMusicView("explore");
          break;
        case "music.goLibrary":
          setMusicView("library");
          break;
      }
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [resyncExploreWebview, setMusicView, createMusicPlaylist, openMusicPlaylist, setNavCollapsed]);
}
