import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";

import {
  presenceStamp,
  samePresence,
  type PresenceStamp,
} from "@/lib/discordPresenceInputs";
import { buildPresence, createPresenceSessions } from "@/lib/discordPresenceSnapshot";
import { getMainPlaybackBridge, subscribeMainPlaybackBridge } from "@/lib/mainPlaybackBridge";
import { useRuforgeStore } from "@/store/ruforgeStore";

/** Must stay well under Rust STALE_AFTER (45s). */
const HEARTBEAT_MS = 15_000;

function isMainPresenceWindow(): boolean {
  try {
    return getCurrentWindow().label === "main";
  } catch {
    return false;
  }
}

export function setupDiscordPresenceTransport(): () => void {
  if (!isMainPresenceWindow()) {
    return () => undefined;
  }

  let sessions = createPresenceSessions();
  let lastEnabled: boolean | null = null;
  let inFlight = false;
  let queued = false;
  let forceQueued = false;
  /** Last activity sent to Rust; most store changes leave it untouched, so they send nothing. */
  let lastSentKey: string | null = null;
  /** Inputs of the last snapshot built; unchanged inputs skip the rebuild. */
  let lastStamp: PresenceStamp | null = null;

  const pushOnce = async (force: boolean) => {
    const st = useRuforgeStore.getState();
    const enabled = st.settings.discordPresenceEnabled;
    if (lastEnabled !== enabled) {
      await invoke("discord_rpc_set_enabled", { enabled });
      lastEnabled = enabled;
      lastSentKey = null;
      lastStamp = null;
      sessions = createPresenceSessions();
    }
    if (!enabled) return;

    const bridge = getMainPlaybackBridge();
    const now = Date.now();
    const stamp = presenceStamp(st, bridge, now);
    if (!force && lastStamp && samePresence(lastStamp, stamp)) return;
    lastStamp = stamp;
    const snapshot = buildPresence(st, bridge, sessions, now);
    const key = snapshot ? JSON.stringify(snapshot) : "clear";
    if (!force && key === lastSentKey) return;
    if (snapshot) {
      await invoke("discord_rpc_set_activity", { payload: snapshot });
    } else {
      sessions = createPresenceSessions();
      await invoke("discord_rpc_clear_activity");
    }
    lastSentKey = key;
  };

  const push = async (force: boolean) => {
    if (force) forceQueued = true;
    if (inFlight) {
      queued = true;
      return;
    }
    inFlight = true;
    do {
      queued = false;
      const forceThis = forceQueued;
      forceQueued = false;
      try {
        await pushOnce(forceThis);
      } catch (err) {
        lastSentKey = null;
        lastStamp = null;
        console.error("[discord-presence]", err);
      }
    } while (queued);
    inFlight = false;
  };

  const refresh = () => {
    void push(false);
  };

  void push(true);
  const unsubBridge = subscribeMainPlaybackBridge(refresh);
  const unsubStore = useRuforgeStore.subscribe(refresh);
  // The heartbeat always sends, even unchanged, so Rust never marks the activity stale.
  const heartbeat = window.setInterval(() => void push(true), HEARTBEAT_MS);

  return () => {
    window.clearInterval(heartbeat);
    unsubBridge();
    unsubStore();
  };
}
