import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";

/** False only when the backend confirms the desktop cannot host the overlay (Wayland, no compositor); true while unknown. */
export function useIslandOverlaySupported(): boolean {
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    let live = true;
    invoke<boolean>("island_overlay_supported")
      .then((ok) => {
        if (live) setSupported(ok);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  return supported;
}
