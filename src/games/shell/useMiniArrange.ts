import { useEffect, useRef, type MutableRefObject } from "react";
import {
  currentMonitor,
  getCurrentWindow,
} from "@tauri-apps/api/window";
import { listenPrivateState, pushPrivateRecord } from "@/lib/privateMailbox";
import type { GameLayoutSaveRecord } from "../lib/gameDetectionHost";
import { arrangeGhostDecision, shouldSaveLayoutsOnArrangeExit } from "../lib/gameOverlayGate";
import { listenGameOverlayArrange } from "../lib/gameOverlayHost";
import {
  EMPTY_GAME_STATE,
  GAME_LAYOUT_SAVE_EVENT,
  GAME_STATE_EVENT,
  nearestCorner,
  type GameState,
} from "../lib/games";

type Options = {
  ghostModeRef: MutableRefObject<boolean>;
  setGhostMode: (on: boolean) => void;
  ghostOpacity: number;
};

/** Video mini: leave ghost while arranging the overlay, then save layout / restore ghost. */
export function useMiniArrange({ ghostModeRef, setGhostMode, ghostOpacity }: Options) {
  const arrangeGhostSnapshotRef = useRef(false);
  const gameStateForArrangeRef = useRef<GameState>(EMPTY_GAME_STATE);

  useEffect(() => {
    const unlisten = listenPrivateState<GameState>("game-state", GAME_STATE_EVENT, (next) => {
      gameStateForArrangeRef.current = next;
    });
    return () => void unlisten.then((u) => u());
  }, []);

  useEffect(() => {
    const unlisten = listenGameOverlayArrange((active) => {
      const decision = arrangeGhostDecision({
        arrangeActive: active,
        wasGhosted: active ? ghostModeRef.current : arrangeGhostSnapshotRef.current,
      });
      if (active) {
        arrangeGhostSnapshotRef.current = ghostModeRef.current;
        if (decision.leaveGhost) setGhostMode(false);
        void getCurrentWindow().setAlwaysOnTop(true).catch(() => undefined);
        return;
      }
      const gs = gameStateForArrangeRef.current;
      const save = shouldSaveLayoutsOnArrangeExit({
        gameFocused: gs.focused,
        gameId: gs.gameId,
      });
      const finish = () => {
        if (decision.restoreGhost) setGhostMode(true);
      };
      if (!save || !gs.gameId) {
        finish();
        return;
      }
      void (async () => {
        const win = getCurrentWindow();
        const [pos, outer, inner, scale, monitor] = await Promise.all([
          win.outerPosition(),
          win.outerSize(),
          win.innerSize(),
          win.scaleFactor(),
          currentMonitor(),
        ]);
        if (!monitor) return;
        const layout = {
          corner: nearestCorner(
            { x: pos.x, y: pos.y, width: outer.width, height: outer.height },
            {
              x: monitor.position.x,
              y: monitor.position.y,
              width: monitor.size.width,
              height: monitor.size.height,
            },
          ),
          x: Math.round((pos.x - monitor.position.x) / scale),
          y: Math.round((pos.y - monitor.position.y) / scale),
          width: Math.round(inner.width / scale),
          height: Math.round(inner.height / scale),
          opacity: ghostOpacity,
        };
        const record: GameLayoutSaveRecord = { gameId: gs.gameId!, layout };
        await pushPrivateRecord("game-layout-save", "main", GAME_LAYOUT_SAVE_EVENT, record);
      })()
        .catch((e) => console.error("arrange layout save failed", e))
        .finally(finish);
    });
    return () => void unlisten.then((u) => u());
  }, [ghostOpacity, ghostModeRef, setGhostMode]);
}
