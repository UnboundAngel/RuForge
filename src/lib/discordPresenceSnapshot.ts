import { primaryArtist, rawArtistFromFile } from "@/components/music/musicArtist";
import { fileVideoId } from "@/components/music/musicOutsideRecommend";
import type { MainPlaybackSnapshot } from "@/context/MainPlaybackContext";
import { handoffPosition, isMiniOwner } from "@/lib/activityTypes";
import { clipText } from "@/lib/clipText";
import { jobDisplayTitle } from "@/lib/playlistFlyTargets";
import { isAudioOnlyPath } from "@/mediaKind";
import type { useRuforgeStore } from "@/store/ruforgeStore";
import type { MediaFile } from "@/types";

type StoreState = ReturnType<typeof useRuforgeStore.getState>;

export type PresenceInput = Pick<
  StoreState,
  | "settings"
  | "playingFile"
  | "activityOwner"
  | "activityHandoff"
  | "activeTab"
  | "navMode"
  | "downloadJobs"
  | "settingsOpen"
  | "downloaderOpen"
>;

/** Mirrors Rust `DiscordActivityPayload`; Rust re-checks every field. */
export type DiscordActivityPayload = {
  kind: "playing" | "listening" | "watching";
  details: string | null;
  state: string | null;
  startTimestamp: number | null;
  endTimestamp: number | null;
  /** Asks Rust for a large image; it resolves the album cover or falls back to the thumbnail. */
  showCover: boolean;
  mbReleaseId: string | null;
  largeText: string | null;
  youtubeId: string | null;
  /** Field the member list shows after "Listening to" / "Watching"; "name" shows RuForge. */
  statusLine: "name" | "state" | "details";
};

/** Anchors that keep Discord's elapsed timers from resetting on every page swap or glitch. */
export type PresenceSessions = {
  browseStartedAt: number | null;
  media: { identity: string; start: number; end: number | null } | null;
};

export function createPresenceSessions(): PresenceSessions {
  return { browseStartedAt: null, media: null };
}

/** Keeps the "and 2 more" suffix inside Discord's 128 character limit. */
const DOWNLOAD_NAME_MAX = 90;

function mediaTitle(file: MediaFile): string {
  return file.canonicalTitle?.trim() || file.name || "RuForge";
}

function musicArtist(file: MediaFile): string {
  const canonical = file.canonicalArtist?.trim();
  return primaryArtist(canonical || rawArtistFromFile(file));
}

type MediaLines = Pick<
  DiscordActivityPayload,
  | "kind"
  | "details"
  | "state"
  | "showCover"
  | "mbReleaseId"
  | "largeText"
  | "youtubeId"
  | "statusLine"
>;

type Playback = { file: MediaFile; paused: boolean; currentTime: number; duration: number };

function mediaPayload(
  sessions: PresenceSessions,
  lines: MediaLines,
  playback: Playback,
  now: number,
): DiscordActivityPayload {
  sessions.browseStartedAt = null;
  if (playback.paused) {
    sessions.media = null;
    return { ...lines, startTimestamp: null, endTimestamp: null };
  }
  const t = Math.max(0, playback.currentTime);
  const { duration } = playback;
  const dur = duration > 0 && Number.isFinite(duration) ? Math.floor(duration) : 0;
  const identity = `${lines.kind}\0${lines.details}\0${dur}`;
  const start = now - Math.floor(t);
  const prev = sessions.media;
  const same = prev?.identity === identity;
  // Tab swaps can briefly report 0:00 while the same track keeps playing.
  const glitch = same && t < 1.5 && now - prev.start > 3;
  if (!glitch && (!same || Math.abs(prev.start - start) > 2)) {
    sessions.media = { identity, start, end: dur > 0 ? start + dur : null };
  }
  const anchor = sessions.media!;
  return { ...lines, startTimestamp: anchor.start, endTimestamp: anchor.end };
}

function browsePayload(
  sessions: PresenceSessions,
  details: string,
  now: number,
): DiscordActivityPayload {
  sessions.media = null;
  sessions.browseStartedAt ??= now;
  return {
    kind: "playing",
    details,
    state: null,
    startTimestamp: sessions.browseStartedAt,
    endTimestamp: null,
    showCover: false,
    mbReleaseId: null,
    largeText: null,
    youtubeId: null,
    statusLine: "name",
  };
}

type ActiveDownloads = { count: number; firstTitle: string | null };

/** Jobs update on every progress tick, so the scan runs once per store array. */
const activeDownloadsCache = new WeakMap<StoreState["downloadJobs"], ActiveDownloads>();

function activeDownloads(jobs: StoreState["downloadJobs"]): ActiveDownloads {
  let found = activeDownloadsCache.get(jobs);
  if (!found) {
    found = { count: 0, firstTitle: null };
    for (const job of jobs) {
      if (job.status !== "downloading") continue;
      found.count += 1;
      found.firstTitle ??= jobDisplayTitle(job);
    }
    activeDownloadsCache.set(jobs, found);
  }
  return found;
}

function downloadsLine(jobs: StoreState["downloadJobs"], showTitles: boolean): string | null {
  const { count, firstTitle } = activeDownloads(jobs);
  if (count === 0) return null;
  const more = count - 1;
  if (!showTitles || !firstTitle) return more > 0 ? `Downloading ${count} files` : "Downloading something";
  const title = clipText(firstTitle, DOWNLOAD_NAME_MAX);
  return more > 0 ? `Downloading ${title} and ${more} more` : `Downloading ${title}`;
}

function browseLine(st: PresenceInput): string | null {
  if (st.settingsOpen) return "Mingling in the settings";
  if (st.downloaderOpen) return "Looking for something to download";
  if (st.activeTab === "explorer") return "Exploring YouTube";
  if (st.navMode === "music") return "Finding something to listen to";
  if (st.activeTab === "media") return "Exploring the video library";
  if (st.activeTab === "player") return "In the player";
  return null;
}

function currentPlayback(
  st: PresenceInput,
  bridge: MainPlaybackSnapshot | null,
  nowMs: number,
): Playback | null {
  const mini = isMiniOwner(st.activityOwner);
  if (mini) {
    const h = st.activityHandoff;
    if (!h) return null;
    return {
      file: h.file,
      paused: h.paused,
      currentTime: handoffPosition(h, nowMs),
      duration: h.file.duration ?? 0,
    };
  }
  const file = st.playingFile;
  if (!file) return null;
  return {
    file,
    paused: bridge?.paused ?? true,
    currentTime: bridge?.currentTime ?? 0,
    duration: bridge && bridge.duration > 0 ? bridge.duration : (file.duration ?? 0),
  };
}

/** Rust picks the picture (album cover, else the thumbnail) from the ids; this only asks for it. */
function mediaAssets(
  file: MediaFile,
  isMusic: boolean,
  settings: PresenceInput["settings"],
): Pick<MediaLines, "showCover" | "mbReleaseId" | "largeText" | "youtubeId"> {
  const showTitles = settings.discordPresenceShowTitles;
  const showCover = showTitles && settings.discordPresenceShowCovers;
  const album = file.canonicalAlbum?.trim() || file.album?.trim();
  return {
    showCover,
    mbReleaseId: showCover && isMusic ? file.mbReleaseId?.trim() || null : null,
    largeText: showCover ? (isMusic ? album : file.youtube?.channel?.trim()) || null : null,
    youtubeId: showTitles ? fileVideoId(file) : null,
  };
}

function musicLines(file: MediaFile, paused: boolean, showTitles: boolean) {
  const artist = showTitles ? musicArtist(file) : "";
  const state = paused ? (artist ? `${artist} - Paused` : "Paused") : artist || null;
  return {
    kind: "listening" as const,
    details: showTitles ? mediaTitle(file) : "Listening to music",
    state,
    statusLine: artist ? ("state" as const) : ("name" as const),
  };
}

function videoLines(file: MediaFile, paused: boolean, showTitles: boolean) {
  return {
    kind: "watching" as const,
    details: showTitles ? mediaTitle(file) : "Watching a video",
    state: paused ? "Paused" : null,
    statusLine: showTitles ? ("details" as const) : ("name" as const),
  };
}

function mediaLines(playback: Playback, settings: PresenceInput["settings"]): MediaLines {
  const { file, paused } = playback;
  const isMusic = isAudioOnlyPath(file.path);
  const showTitles = settings.discordPresenceShowTitles;
  const lines = isMusic ? musicLines(file, paused, showTitles) : videoLines(file, paused, showTitles);
  return { ...lines, ...mediaAssets(file, isMusic, settings) };
}

export function buildPresence(
  st: PresenceInput,
  bridge: MainPlaybackSnapshot | null,
  sessions: PresenceSessions,
  nowMs = Date.now(),
): DiscordActivityPayload | null {
  const { settings } = st;
  if (!settings.discordPresenceEnabled) return null;
  const showTitles = settings.discordPresenceShowTitles;
  const now = Math.floor(nowMs / 1000);

  const playback = currentPlayback(st, bridge, nowMs);
  if (playback) return mediaPayload(sessions, mediaLines(playback, settings), playback, now);

  const downloading = downloadsLine(st.downloadJobs, showTitles);
  if (downloading) return browsePayload(sessions, downloading, now);
  if (!settings.discordPresenceShowBrowsing) return null;
  const browsing = browseLine(st);
  return browsing ? browsePayload(sessions, browsing, now) : null;
}
