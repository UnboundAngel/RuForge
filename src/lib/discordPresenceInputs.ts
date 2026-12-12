import type { MainPlaybackSnapshot } from "@/context/MainPlaybackContext";
import type { PresenceInput } from "@/lib/discordPresenceSnapshot";

/** Where the snapshot re-anchors its elapsed timer; smaller drift cannot change the payload. */
const DRIFT_SECONDS = 2;

/** What `buildPresence` read last time; the bridge ticks several times a second, the payload rarely moves. */
export type PresenceStamp = {
  refs: unknown[];
  mediaKey: string | null;
  paused: boolean;
  duration: number;
  position: number;
  at: number;
};

export function presenceStamp(
  st: PresenceInput,
  bridge: MainPlaybackSnapshot | null,
  nowMs: number,
): PresenceStamp {
  return {
    refs: [
      st.settings,
      st.playingFile,
      st.activityOwner,
      st.activityHandoff,
      st.activeTab,
      st.navMode,
      st.downloadJobs,
      st.settingsOpen,
      st.downloaderOpen,
    ],
    mediaKey: bridge?.mediaKey ?? null,
    paused: bridge?.paused ?? true,
    duration: bridge?.duration ?? 0,
    position: bridge?.currentTime ?? 0,
    at: nowMs,
  };
}

export function samePresence(a: PresenceStamp, b: PresenceStamp): boolean {
  if (a.mediaKey !== b.mediaKey || a.paused !== b.paused || a.duration !== b.duration) return false;
  if (a.refs.some((ref, i) => ref !== b.refs[i])) return false;
  if (a.paused) return true;
  const expected = a.position + (b.at - a.at) / 1000;
  return Math.abs(b.position - expected) <= DRIFT_SECONDS;
}
