import { useState } from "react";
import { useRuforgeStore } from "@/store/ruforgeStore";

/**
 * Key for MusicShell's detail AnimatePresence. The shell stays mounted under a hidden
 * <Activity> outside music mode, where effects are torn down, so a mode="wait" exit started
 * there (profile chip from the video library) never completes and the old page sticks.
 * Remounting on a hidden-time change shows the new page directly. StrictMode masks this in dev.
 * The profile chip flips navMode and musicDetail in one store set, so the change lands in the
 * same render that reveals the shell; that counts as hidden-time too, judged by the last render.
 */
export function useMusicDetailSwapKey(): number {
  const musicDetail = useRuforgeStore((s) => s.musicDetail);
  const visible = useRuforgeStore((s) => s.navMode === "music");
  const [seen, setSeen] = useState({ musicDetail, visible });
  const [key, setKey] = useState(0);
  if (seen.musicDetail !== musicDetail || seen.visible !== visible) {
    setSeen({ musicDetail, visible });
    if (seen.musicDetail !== musicDetail && !(visible && seen.visible)) setKey((k) => k + 1);
  }
  return key;
}
