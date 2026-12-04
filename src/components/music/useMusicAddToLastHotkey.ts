import { useEffect } from "react";
import { matchHotkeyEvent } from "@/hooks/useHotkeys";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { mediaPathKey } from "@/lib/mediaPathMatch";
import { lastMusicPlaylist } from "./musicLastPlaylist";
import { musicPlaylistRecords } from "./musicPlaylists";

const IDS = ["music.addToLastPlaylist"] as const;

/** One key sends the playing song to the playlist that last took a song. */
export function useMusicAddToLastHotkey() {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!matchHotkeyEvent(e, IDS)) return;
      e.preventDefault();
      e.stopPropagation();
      const s = useRuforgeStore.getState();
      const file = s.playingFile;
      if (!file) {
        s.notify("Play a song first");
        return;
      }
      const record = lastMusicPlaylist(musicPlaylistRecords(s.virtualPlaylistRecords));
      if (!record) {
        s.notify("Add a song to a playlist once, then this key repeats it");
        return;
      }
      const key = mediaPathKey(file.path);
      if (record.items.some((i) => mediaPathKey(i.path) === key)) {
        s.notify(`Already in ${record.title}`);
        return;
      }
      s.addToVirtualPlaylist(record.id, [file.path]);
      s.notify(`Added to ${record.title}`);
    };
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, []);
}
