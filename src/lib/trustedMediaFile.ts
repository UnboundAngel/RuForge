import { handoffPosition, type ActivityHandoffSyncPayload } from "@/lib/activityTypes";
import { mediaPathsMatch } from "@/lib/mediaPathMatch";
import { findKnownMediaFile } from "@/lib/trustedMediaPath";
import { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";

/** Main's own copy of an incoming file, or null when main does not already know that path. */
export function resolveTrustedMediaFile(
  file: unknown,
  opts: { includeHandoff?: boolean } = {},
): MediaFile | null {
  if (!file || typeof file !== "object") return null;
  const st = useRuforgeStore.getState();
  return findKnownMediaFile((file as { path?: unknown }).path, {
    entries: st.entries,
    files: [st.playingFile, ...(opts.includeHandoff === false ? [] : [st.activityHandoff?.file])],
    lists: [st.folderAudioPlaylist, st.musicShuffleBasePlaylist],
  });
}

/** Within this a playing mini's position is just the clock advancing, already covered by `syncedAt`. */
const POSITION_EPSILON_S = 1;

/** Applies a mini's playback report; a path main does not already know is dropped. */
export function applyActivityHandoffSync(payload: ActivityHandoffSyncPayload | null): void {
  if (!payload || typeof payload !== "object") return;
  const st = useRuforgeStore.getState();
  const current = st.activityHandoff;
  const file =
    current && typeof payload.path === "string" && mediaPathsMatch(current.file.path, payload.path)
      ? current.file
      : resolveTrustedMediaFile({ path: payload.path });
  if (!file) return;
  const startTime = Number(payload.startTime);
  if (!Number.isFinite(startTime)) return;
  if (
    current &&
    current.file === file &&
    current.paused === payload.paused &&
    Math.abs(handoffPosition(current) - startTime) < POSITION_EPSILON_S
  ) {
    return;
  }
  st.syncActivityHandoff(payload.surface, { file, startTime, paused: payload.paused === true });
}

export function filterTrustedMediaPaths(paths: unknown): string[] {
  if (!Array.isArray(paths)) return [];
  return paths.flatMap((p) => {
    const known = resolveTrustedMediaFile({ path: p });
    return known ? [known.path] : [];
  });
}
