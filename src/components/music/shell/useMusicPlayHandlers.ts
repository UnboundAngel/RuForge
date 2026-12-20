import { useCallback } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { setPendingListenEndReason } from "@/lib/musicListenSession";
import type { MediaFile } from "@/types";
import { musicQueueSource, type MusicQueueSource } from "../musicQueueSource";

export function useMusicPlayHandlers() {
  const playMusicQueue = useRuforgeStore((s) => s.playMusicQueue);
  const handlePlayFolderNeighbor = useRuforgeStore((s) => s.handlePlayFolderNeighbor);

  const handlePlayFile = useCallback((
    file: MediaFile,
    playlist?: MediaFile[],
    source?: MusicQueueSource | null,
    opts?: { shuffle?: boolean },
  ) => {
    setPendingListenEndReason("manual_switch");
    playMusicQueue(file, playlist ?? [file], source ?? null, opts);
  }, [playMusicQueue]);

  const handlePlayQueueRow = useCallback((file: MediaFile) => {
    handlePlayFolderNeighbor(file, { clearSessionLoop: true });
  }, [handlePlayFolderNeighbor]);

  const handlePlayHistoryRow = useCallback((file: MediaFile) => {
    setPendingListenEndReason("manual_switch");
    playMusicQueue(file, [file], musicQueueSource("recent", "Recently listened"));
  }, [playMusicQueue]);

  return { handlePlayFile, handlePlayQueueRow, handlePlayHistoryRow };
}
