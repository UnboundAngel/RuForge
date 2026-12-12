import type { MediaFile } from "@/types";

export type ActivityOwner = "main" | "video-mini" | "music-mini";

export type MiniSurface = "video-mini" | "music-mini";

export function isMiniOwner(owner: ActivityOwner | null | undefined): owner is MiniSurface {
  return owner === "video-mini" || owner === "music-mini";
}

export type ActivityMiniTeardownPayload = {
  surface: MiniSurface;
};

export type ActivityHandoffSnapshot = {
  file: MediaFile;
  startTime: number;
  paused: boolean;
};

/** What a mini sends through the private mailbox; main rebuilds the file from its own store by path. */
export type ActivityHandoffSyncPayload = Omit<ActivityHandoffSnapshot, "file"> & {
  surface: MiniSurface;
  path: string;
};

/** `syncedAt` (ms) is when `startTime` was read, so a playing mini's position can advance. */
export type ActivityHandoffState = ActivityHandoffSnapshot & { syncedAt: number };

export function handoffPosition(h: ActivityHandoffState, now = Date.now()): number {
  if (h.paused) return h.startTime;
  return h.startTime + Math.max(0, now - h.syncedAt) / 1000;
}

export type ActivityRenderState = "idle" | "main-music" | "main-video" | "mini-owned";

export type CurrentActivity = {
  renderState: ActivityRenderState;
  hasSession: boolean;
  awayFromOwningSurface: boolean;
  file: MediaFile | null;
  paused: boolean;
  currentTime: number;
  duration: number;
  coverSrc: string | null;
  isStub: boolean;
  stubLabel: string | null;
  hasLivePlayback: boolean;
};
