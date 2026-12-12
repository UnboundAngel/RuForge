import { useSyncExternalStore } from "react";
import { listen } from "@tauri-apps/api/event";

let busy = false;
let listening = false;
const subscribers = new Set<() => void>();

function subscribe(onChange: () => void): () => void {
  // Never unlistens, so leaving the tab mid-check and coming back still shows it busy.
  if (!listening) {
    listening = true;
    void listen<{ busy?: boolean }>("ruforge-updater-check-status", (e) => {
      busy = !!e.payload.busy;
      subscribers.forEach((fn) => fn());
    });
  }
  subscribers.add(onChange);
  return () => subscribers.delete(onChange);
}

/** True while a user-started update check runs. */
export function useUpdateCheckBusy(): boolean {
  return useSyncExternalStore(subscribe, () => busy);
}
