import { useEffect } from "react";

type SnapWindow = Window & {
  snapLayout?: { attach: () => void; detach: () => Promise<void> };
  __SNAP_LAYOUT_IS_ATTACHED__?: () => boolean;
};

/**
 * tauri-plugin-snap-layout only clears its hover on WM_NCMOUSELEAVE. When another app takes focus with the
 * cursor on maximize, that message never comes: the button keeps its hover look, Windows can leave the snap
 * flyout up, and the plugin never re-arms leave tracking. A pointer move inside the webview proves the cursor
 * is off the plugin's native window, so rebuilding the overlay then clears the stale state.
 */
export function useSnapHoverRecovery(buttonId: string): void {
  useEffect(() => {
    const w = window as SnapWindow;
    if (!w.snapLayout) return;
    let resetting = false;

    const onMove = () => {
      if (resetting) return;
      const btn = document.getElementById(buttonId);
      if (!btn?.classList.contains("is-hovered")) return;
      const snap = w.snapLayout;
      if (!snap || w.__SNAP_LAYOUT_IS_ATTACHED__?.() === false) return;
      resetting = true;
      btn.classList.remove("is-hovered");
      void snap
        .detach()
        .then(() => {
          // Auto-hide chrome detaches on purpose while the title band is folded away; leave that alone.
          if (document.documentElement.dataset.rfChromeHidden !== "1") snap.attach();
        })
        .finally(() => {
          resetting = false;
        });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [buttonId]);
}
