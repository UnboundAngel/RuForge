import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isLinuxPlatform } from "../platformPaths";

export const WAYLAND_SHORTCUT_NOTE =
  "On Wayland this only works while a RuForge window is focused. Log in with X11 to use it anywhere.";

let known: boolean | null = isLinuxPlatform() ? null : false;
let pending: Promise<boolean> | null = null;

/** The session type cannot change while RuForge runs, so the backend is asked once per webview. */
export function isWaylandSession(): Promise<boolean> {
  if (known !== null) return Promise.resolve(known);
  pending ??= invoke<boolean>("desktop_session_is_wayland")
    .catch(() => false)
    .then((on) => (known = on));
  return pending;
}

export function useWaylandSession(): boolean {
  const [wayland, setWayland] = useState(known ?? false);
  useEffect(() => {
    let live = true;
    void isWaylandSession().then((on) => {
      if (live) setWayland(on);
    });
    return () => {
      live = false;
    };
  }, []);
  return wayland;
}

/** Appends the Wayland caveat to a system-wide shortcut's description. */
export function withWaylandNote(description: string, wayland: boolean): string {
  return wayland ? `${description} ${WAYLAND_SHORTCUT_NOTE}` : description;
}
