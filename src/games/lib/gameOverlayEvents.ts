export const GAME_OVERLAY_QUERY = "rf-overlay";
export const GAME_OVERLAY_LABEL = "rf-overlay";
export const GAME_OVERLAY_FG_EVENT = "game-overlay-fg";
export const GAME_OVERLAY_STATE_EVENT = "game-overlay-state";
export const GAME_OVERLAY_ACTION_EVENT = "game-overlay-action";
export const GAME_OVERLAY_ARRANGE_EVENT = "game-overlay-arrange";
export const GAME_OVERLAY_SESSION_EVENT = "game-overlay-session";

export type GameOverlayFgState = {
  mainForeground: boolean;
  exclusiveFullscreen: boolean;
};

export type GameOverlaySession = {
  arrangeMode: boolean;
  focusPanel?: string | null;
  accent: string;
};

export type GameOverlayNowPlaying = {
  title: string;
  paused: boolean;
  hasNext: boolean;
  source: "main" | "video-mini" | "music-mini";
};

export type GameOverlayDownloadRow = {
  id: string;
  title: string;
  percent: number | null;
  status: string;
};

export type GameOverlayNotificationRow = {
  id: string;
  title: string;
  subtitle: string | null;
  read: boolean;
  createdAt: number;
};

export type GameOverlayGlanceResource = {
  url: string;
  name: string;
  pinned: boolean;
};

export type GameOverlayGlancePanel = {
  gameId: string;
  gameName: string;
  pinned: { url: string; name: string } | null;
  resources: GameOverlayGlanceResource[];
};

export type GameOverlayStatePayload = {
  nowPlaying: GameOverlayNowPlaying | null;
  downloads: GameOverlayDownloadRow[];
  notifications: GameOverlayNotificationRow[];
  glance: GameOverlayGlancePanel | null;
  focusPanel: string | null;
  arrangeMode: boolean;
};

export type GameOverlayAction =
  | { type: "togglePlay" }
  | { type: "seekBy"; delta: number }
  | { type: "skipNext" }
  | { type: "openDownloads" }
  | { type: "openGlance"; url: string; name: string }
  | { type: "pinGlance"; url: string; name: string }
  | { type: "unpinGlance" }
  | { type: "close" };

export function isGameOverlayDocument(): boolean {
  return new URLSearchParams(window.location.search).get("rfWindow") === GAME_OVERLAY_QUERY;
}
