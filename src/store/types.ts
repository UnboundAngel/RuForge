import type {
  SponsorBlockCategoryMode,
  SponsorBlockCategoryStats,
  SponsorBlockSkipCategory,
} from "../sponsorBlock";
import {
  defaultCategoryModes,
  defaultCategoryStats,
  mergeCategoryModes,
  mergeCategoryStats,
} from "../sponsorBlock";
import {
  DEFAULT_OUTPUT_DIR,
  RUFORGE_INTERNAL_DIR,
  isLinuxPlatform,
} from "../platformPaths";
import { readSessionLoopMode, type LoopMode } from "../playbackLoopStorage";
import { normalizeHotkeyOverrides, type HotkeyOverrides } from "../lib/hotkeys";
import { normalizeMutedList } from "../notifications/muteModel";
import type { NotificationMuteKey } from "../notifications/types";
import { normalizeGames, type GameRecord } from "../lib/gamesSettings";
import {
  DEFAULT_EQUALIZER_PROFILES,
  normalizeEqualizerProfiles,
  type EqualizerProfiles,
} from "../playback/equalizer/eqProfiles";

export type { LoopMode };

export type ActiveTab = "downloader" | "media" | "player" | "settings" | "explorer" | "games";

/** The tabs a video can be opened from, and so where closing the player returns to. */
export type BrowseTab = "media" | "games";

/** Shell persona cycled from the radial menu center (logo / settings scope later). */
export type NavMode = "default" | "music";

const NAV_MODE_ORDER: NavMode[] = ["default", "music"];

export function nextNavMode(current: NavMode): NavMode {
  const i = NAV_MODE_ORDER.indexOf(current);
  return NAV_MODE_ORDER[(i < 0 ? 0 : i + 1) % NAV_MODE_ORDER.length];
}

/** Music shell browse surface (Home / Explore / Library). */
export type MusicView = "home" | "explore" | "library";

/** Drill-down target inside Music mode (artist, album, or song page). */
export type MusicDetail =
  | { kind: "artist"; key: string }
  | { kind: "album"; artistKey: string; key: string }
  | { kind: "song"; path: string }
  | { kind: "liked"; backTo?: "profile" }
  | { kind: "playlist"; id: string }
  | { kind: "profile" }
  | { kind: "stats"; backTo?: "profile" }
  | { kind: "achievements"; family?: string; tier?: string };

/** Signed-in YouTube account read from the embedded Explorer session. */
export type YouTubeExplorerProfile = {
  displayName: string;
  avatarUrl: string | null;
  /** @handle when the probe can read it from channel URLs. */
  channelHandle?: string | null;
};

/** Titlebar chip: pending (hydrated cache), signed-in, or signed-out. */
export type YoutubeSessionStatus = "pending" | "signed-in" | "signed-out";

export type SettingsTab =
  | "general"
  | "downloads"
  | "playback"
  | "appearance"
  | "shortcuts"
  | "advanced"
  | "debugging";

export type GalleryFilter = "all" | "playlists" | "in-progress" | "watched";

export { DEFAULT_OUTPUT_DIR, RUFORGE_INTERNAL_DIR };

/** yt-dlp `--sub-langs` presets; label is Settings UI only. */
export const DOWNLOAD_SUBTITLE_LANG_PRESETS: ReadonlyArray<{ label: string; ytdlp: string }> = [
  { label: "English", ytdlp: "en.*" },
  { label: "Spanish", ytdlp: "es.*" },
  { label: "French", ytdlp: "fr.*" },
  { label: "German", ytdlp: "de.*" },
  { label: "Portuguese", ytdlp: "pt.*" },
  { label: "Japanese", ytdlp: "ja.*" },
  { label: "Korean", ytdlp: "ko.*" },
  { label: "Chinese", ytdlp: "zh.*" },
  { label: "English + Spanish", ytdlp: "en.*,es.*" },
  { label: "English + Spanish + French", ytdlp: "en.*,es.*,fr.*" },
] as const;

export function downloadSubtitleLangLabel(ytdlp: string): string {
  const hit = DOWNLOAD_SUBTITLE_LANG_PRESETS.find((p) => p.ytdlp === ytdlp);
  return hit?.label ?? DOWNLOAD_SUBTITLE_LANG_PRESETS[0].label;
}

/** Value passed to yt-dlp `--sub-langs` from persisted settings. */
export function effectiveDownloadSubLangs(settings: {
  downloadSubtitles: boolean;
  downloadSubtitleLangs: string;
}): string {
  if (!settings.downloadSubtitles) return "";
  const langs = settings.downloadSubtitleLangs?.trim();
  return langs || "en.*";
}

/** Hard ceiling for Settings + queue (`downloadQueueSlice` mirrors this from `settings`). */
export const MAX_CONCURRENT_DOWNLOADS_CAP = 6;

export const DEFAULT_MAX_CONCURRENT_DOWNLOADS = 1;

/** Values beyond the three presets use Settings “Custom” (numeric stepper from 4 … cap). */
export const CUSTOM_CONCURRENT_DOWNLOADS_MIN = 4;

export function clampMaxConcurrentDownloads(n: unknown): number {
  const x =
    typeof n === "number" && Number.isFinite(n) ? Math.floor(n) : DEFAULT_MAX_CONCURRENT_DOWNLOADS;
  return Math.min(MAX_CONCURRENT_DOWNLOADS_CAP, Math.max(1, x));
}

export type AppDensity = "cozy" | "compact";
/** Playback volume leveling: off, one gain per file, or per file plus evening out loud and quiet passages. */
export type VolumeLevelingMode = "off" | "file" | "dynamic";

export function normalizeAppDensity(raw: unknown): AppDensity {
  return raw === "compact" ? "compact" : "cozy";
}

/** When the desktop Dynamic Island overlay may appear over other apps. */
export type IslandMode = "always" | "active" | "off";

export function normalizeIslandMode(raw: unknown): IslandMode {
  return raw === "always" || raw === "off" ? raw : "active";
}

export interface RuforgeSettings {
  launchAtStartup: boolean;
  /** Set once RuForge has applied `launchAtStartup` to Windows; after that the OS entry is the truth. */
  launchAtStartupRegistered: boolean;
  minimizeToTray: boolean;
  /** When true, yt-dlp extracts audio only (`-x`) using `downloadAudioFormat`. */
  downloadAudioOnly: boolean;
  /** When true, per-row audio toggles in the download queue also update `downloadAudioOnly`. */
  rememberAudioOnlyDefault: boolean;
  /** yt-dlp `--audio-format` (m4a, mp3, opus). */
  downloadAudioFormat: string;
  preferredQuality: string;
  accentColor: string;
  /** When true, video mode keeps the original warm brown palette instead of Music's neutral blacks. */
  legacyVideoColors: boolean;
  /** App chrome sizing: Cozy is the standard 48px title band and 56px rail, Compact the slimmer one. */
  appDensity: AppDensity;
  /** While a video plays in the player, fold the rail and title band into the window rim until the pointer nears them. */
  autoHideChromeWhilePlaying: boolean;
  hardwareAcceleration: boolean;
  storageLimitGB: number;
  browserContext: string;
  cookieFile: string;
  audioAutoAdvanceFolder: boolean;
  audioPrefetchNext: boolean;
  volumeLeveling: VolumeLevelingMode;
  /** Sound styles: 10-band equalizer with presets, one per mode (Settings > Playback). Off by default. Replaces the 0.12.0 `equalizer` key, which seeds both. */
  equalizerProfiles: EqualizerProfiles;
  subtitlePreferredLang: string | null;
  /** When false, yt-dlp skips subtitle sidecars. */
  downloadSubtitles: boolean;
  /** yt-dlp `--sub-langs` for downloads (playback pick is `subtitlePreferredLang`). */
  downloadSubtitleLangs: string;
  /** When true, duplicate YouTube URLs are skipped without prompting. */
  skipDuplicatesAutomatically: boolean;
  /** When true, ffmpeg scrubber sprite sheets are built after each video download. */
  autoDownloadScrubberPreviews: boolean;
  /** Parallel yt-dlp jobs (`downloadQueueSlice.maxConcurrentDownloads` mirrors this). */
  maxConcurrentDownloads: number;
  /**
   * Delay in ms between consecutive download job starts in a batch (e.g. music playlist).
   * 0 = disabled (default). Helps avoid rate-limiting on large multi-track grabs.
   */
  downloadJobStartDelayMs: number;
  /** When true, Settings shows the Debugging tab (group playlist, updater UI cycle, etc.). */
  showDebuggingSettings: boolean;
  /** Dev builds only: the in-app logo shows the candidate app icon under trial. */
  candidateAppIcon: boolean;
  /** Debug log category ids enabled in Settings > Debugging (synced to Rust on change and boot). */
  debugLogEnabledCategories: string[];
  /** Master SponsorBlock toggle (default false until feature ships). */
  sponsorBlockEnabled: boolean;
  sponsorBlockCategoryModes: Record<SponsorBlockSkipCategory, SponsorBlockCategoryMode>;
  sponsorBlockCategoryStats: Record<SponsorBlockSkipCategory, SponsorBlockCategoryStats>;
  /**
   * When true, playing a song in the YouTube Music webview automatically queues
   * an audio-only download for that track (silently, no prompts).
   */
  autoDownloadPlayingSongs: boolean;
  /** When true, a video watched in the Explorer for 15 seconds is queued for download. */
  autoDownloadWatchedVideos: boolean;
  /** When true, playlist Recommended also suggests YouTube Music songs not in the library (seed ids go to YouTube). */
  suggestYoutubeMusicSongs: boolean;
  /** When true, the Video Library shows the signed-in YouTube home feed beside downloaded videos. */
  showYoutubeFeedInLibrary: boolean;
  /** When true, single-video downloads fetch YouTube comments into `{stem}.comments.json`. */
  downloadComments: boolean;
  /** User accepted the LAN companion disclosure before enabling the server. */
  companionServerDisclosureAcknowledged: boolean;
  /** Master: share RuForge activity on Discord Rich Presence (off by default). */
  discordPresenceEnabled: boolean;
  /** When master is on: include media titles in presence (vs generic watching/listening). */
  discordPresenceShowTitles: boolean;
  /** When master is on: include browsing status (library, Explorer, settings, etc.). */
  discordPresenceShowBrowsing: boolean;
  /** When titles are on: album cover or video thumbnail as the activity image. */
  discordPresenceShowCovers: boolean;
  /** When false, new uploads from followed channels stay silent (badges and auto-download still run). */
  watchlistAlerts: boolean;
  /** When false, downloaded YouTube playlists are not checked for videos added later. */
  playlistWatchEnabled: boolean;
  /** Notification groups the user silenced (`NotificationMuteKey`); hidden from the bell and never toasted. */
  notificationMuted: NotificationMuteKey[];
  /** When true, the title bar shows the export-to-drive button (Settings > Export always has it). */
  showExportInTitlebar: boolean;
  /** The bell opens the notification center inside the titlebar island instead of the popover. Renamed from `notificationsInIsland` so the old saved off-by-default value no longer applies. */
  islandNotifications: boolean;
  /** Desktop island over other apps: always, only while something is happening, or never. */
  islandMode: IslandMode;
  /** Rebound keyboard shortcuts by action id; actions not listed use their defaults (`lib/hotkeys.ts`). */
  hotkeyBindings: HotkeyOverrides;
  /** Video mini opacity while ghost mode is on, `MINI_GHOST_OPACITY_MIN` to 1. */
  miniGhostOpacity: number;
  /** Watch the foreground window for known games (Settings > Playback > Games). */
  gameDetectionEnabled: boolean;
  /** System-wide in-game overlay (Settings > Playback > Games). Default on. */
  inGameOverlayEnabled: boolean;
  /** Ghost mode only: pause when playback runs past a chapter end. */
  ghostPauseAtChapterEnd: boolean;
  /** Built-ins first (cannot be deleted), then games the user added. */
  games: GameRecord[];
  /** Games installed through Steam, Epic or GOG join `games` on their own (Settings > Games). */
  autoAddInstalledGames: boolean;
  /** Store keys (`steam:620`) of auto-added games the user removed, so they stay removed. */
  dismissedInstalledGames: string[];
  /** Music sidebar: merge a dropped playlist without the "Merge playlists?" dialog. */
  musicMergeNoConfirm?: boolean;
  /** The one-time GitHub star tip was answered; it never shows again. */
  githubStarAsked?: boolean;
  /** Ids of one-time bell notes already posted. */
  shownNotes?: string[];
}

export const MINI_GHOST_OPACITY_MIN = 0.4;
export const MINI_GHOST_OPACITY_DEFAULT = 0.7;

export function clampMiniGhostOpacity(raw: unknown): number {
  const n = typeof raw === "number" && Number.isFinite(raw) ? raw : MINI_GHOST_OPACITY_DEFAULT;
  return Math.min(1, Math.max(MINI_GHOST_OPACITY_MIN, n));
}

export const DEFAULT_SETTINGS: RuforgeSettings = {
  // On Linux this would write ~/.config/autostart on first run without the user ever asking.
  launchAtStartup: !isLinuxPlatform(),
  launchAtStartupRegistered: false,
  minimizeToTray: true,
  downloadAudioOnly: false,
  rememberAudioOnlyDefault: false,
  // WebKitGTK only plays AAC with the codec pack; Opus always plays there.
  downloadAudioFormat: isLinuxPlatform() ? "opus" : "m4a",
  preferredQuality: "1080p (HD)",
  accentColor: "#EDCF9B",
  legacyVideoColors: false,
  appDensity: "cozy",
  autoHideChromeWhilePlaying: false,
  hardwareAcceleration: true,
  storageLimitGB: 50,
  browserContext: "",
  cookieFile: "",
  audioAutoAdvanceFolder: true,
  audioPrefetchNext: true,
  volumeLeveling: "dynamic",
  equalizerProfiles: DEFAULT_EQUALIZER_PROFILES,
  subtitlePreferredLang: null,
  downloadSubtitles: true,
  downloadSubtitleLangs: "en.*",
  skipDuplicatesAutomatically: false,
  autoDownloadScrubberPreviews: true,
  maxConcurrentDownloads: DEFAULT_MAX_CONCURRENT_DOWNLOADS,
  downloadJobStartDelayMs: 0,
  showDebuggingSettings: false,
  candidateAppIcon: false,
  debugLogEnabledCategories: [],
  sponsorBlockEnabled: true,
  sponsorBlockCategoryModes: defaultCategoryModes(),
  sponsorBlockCategoryStats: defaultCategoryStats(),
  autoDownloadPlayingSongs: true,
  autoDownloadWatchedVideos: false,
  suggestYoutubeMusicSongs: true,
  showYoutubeFeedInLibrary: true,
  downloadComments: false,
  companionServerDisclosureAcknowledged: false,
  discordPresenceEnabled: false,
  discordPresenceShowTitles: true,
  discordPresenceShowBrowsing: true,
  discordPresenceShowCovers: true,
  watchlistAlerts: true,
  playlistWatchEnabled: true,
  notificationMuted: [],
  showExportInTitlebar: false,
  islandNotifications: true,
  islandMode: "active",
  hotkeyBindings: {},
  miniGhostOpacity: MINI_GHOST_OPACITY_DEFAULT,
  gameDetectionEnabled: true,
  inGameOverlayEnabled: true,
  ghostPauseAtChapterEnd: false,
  games: normalizeGames(undefined),
  autoAddInstalledGames: true,
  dismissedInstalledGames: [],
};

/**
 * Hidden legacy default was `"chrome"` (not in downloader UI); `"safari"` was offered but is
 * macOS-only. Treat both as no cookie source. Edge and Brave app-bound cookie encryption on
 * Windows blocks yt-dlp (yt-dlp#10927), so those saved choices move to Internal. Linux has no
 * app-bound encryption and offers both (Chrome there is `google-chrome`).
 */
export function normalizeBrowserContext(raw: string | undefined | null): string {
  const v = (raw ?? "").trim();
  if (!v || v === "chrome" || v === "safari") return "";
  if ((v === "edge" || v === "brave") && !isLinuxPlatform()) return "ruforge";
  return v;
}

/** Value for downloader browser-strip selection (None when unset or legacy chrome). */
export function browserContextForDownloaderUi(raw: string | undefined | null): string {
  return normalizeBrowserContext(raw);
}

export function loadMergedSettings(): RuforgeSettings {
  try {
    const saved = localStorage.getItem("ruforge-settings");
    if (!saved) return DEFAULT_SETTINGS;
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== "object" || parsed === null) return DEFAULT_SETTINGS;
    const stored = parsed as Partial<RuforgeSettings> & { equalizer?: unknown };
    const merged = { ...DEFAULT_SETTINGS, ...stored };
    return {
      ...merged,
      browserContext: normalizeBrowserContext(merged.browserContext),
      equalizerProfiles: normalizeEqualizerProfiles(stored.equalizerProfiles, stored.equalizer),
      maxConcurrentDownloads: clampMaxConcurrentDownloads(merged.maxConcurrentDownloads),
      downloadSubtitles: merged.downloadSubtitles !== false,
      autoDownloadScrubberPreviews: merged.autoDownloadScrubberPreviews !== false,
      autoDownloadPlayingSongs: merged.autoDownloadPlayingSongs !== false,
      autoDownloadWatchedVideos: merged.autoDownloadWatchedVideos === true,
      suggestYoutubeMusicSongs: merged.suggestYoutubeMusicSongs !== false,
      showYoutubeFeedInLibrary: merged.showYoutubeFeedInLibrary !== false,
      downloadComments: merged.downloadComments === true,
      showDebuggingSettings: merged.showDebuggingSettings === true,
      debugLogEnabledCategories: Array.isArray(merged.debugLogEnabledCategories)
        ? merged.debugLogEnabledCategories.filter((x): x is string => typeof x === "string")
        : [],
      sponsorBlockEnabled: merged.sponsorBlockEnabled === true,
      sponsorBlockCategoryModes: mergeCategoryModes(merged.sponsorBlockCategoryModes),
      sponsorBlockCategoryStats: mergeCategoryStats(merged.sponsorBlockCategoryStats),
      companionServerDisclosureAcknowledged:
        merged.companionServerDisclosureAcknowledged === true,
      discordPresenceEnabled: merged.discordPresenceEnabled === true,
      discordPresenceShowTitles: merged.discordPresenceShowTitles !== false,
      discordPresenceShowBrowsing: merged.discordPresenceShowBrowsing !== false,
      discordPresenceShowCovers: merged.discordPresenceShowCovers !== false,
      watchlistAlerts: merged.watchlistAlerts !== false,
      playlistWatchEnabled: merged.playlistWatchEnabled !== false,
      notificationMuted: normalizeMutedList(merged.notificationMuted),
      showExportInTitlebar: merged.showExportInTitlebar === true,
      islandNotifications: merged.islandNotifications !== false,
      islandMode: normalizeIslandMode(merged.islandMode),
      legacyVideoColors: merged.legacyVideoColors === true,
      appDensity: normalizeAppDensity(merged.appDensity),
      autoHideChromeWhilePlaying: merged.autoHideChromeWhilePlaying === true,
      hotkeyBindings: normalizeHotkeyOverrides(merged.hotkeyBindings),
      miniGhostOpacity: clampMiniGhostOpacity(merged.miniGhostOpacity),
      gameDetectionEnabled: merged.gameDetectionEnabled !== false,
      inGameOverlayEnabled: merged.inGameOverlayEnabled !== false,
      ghostPauseAtChapterEnd: merged.ghostPauseAtChapterEnd === true,
      games: normalizeGames(merged.games),
      autoAddInstalledGames: merged.autoAddInstalledGames !== false,
      dismissedInstalledGames: Array.isArray(merged.dismissedInstalledGames)
        ? // Bounded so a settings file edited by hand cannot grow the per-launch lookup without end.
          [...new Set(merged.dismissedInstalledGames.filter((k): k is string => typeof k === "string"))].slice(-2000)
        : [],
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function readSidebarExpanded(): boolean {
  return localStorage.getItem("ruforge-sidebar-expanded") !== "false";
}

function readNavMode(): NavMode {
  const raw = localStorage.getItem("ruforge-nav-mode");
  if (raw === "music") return "music";
  if (raw === "movie") {
    localStorage.setItem("ruforge-nav-mode", "default");
  }
  return "default";
}

export function readInitialPathsFromLs(): {
  isSidebarExpanded: boolean;
  navMode: NavMode;
} {
  return {
    isSidebarExpanded: readSidebarExpanded(),
    navMode: readNavMode(),
  };
}

const LS_MINI_VOLUME = "miniplayer-volume";
const LS_MINI_LOOP = "miniplayer-loop";

/** Volume is a plain float string (e.g. "0.8"); mute is not persisted to disk. */
export function readInitialPlayerVolumeFromLs(): number {
  try {
    const saved = localStorage.getItem(LS_MINI_VOLUME);
    if (!saved) return 0.8;
    const v = parseFloat(saved);
    return Number.isFinite(v) ? v : 0.8;
  } catch {
    return 0.8;
  }
}

export function readInitialPlayerLoopModeFromLs(): LoopMode {
  try {
    return readSessionLoopMode(localStorage.getItem(LS_MINI_LOOP));
  } catch {
    return "off";
  }
}

export function writePlayerLoopModeToLs(mode: LoopMode): void {
  const session = mode === "one" ? "off" : mode;
  localStorage.setItem(LS_MINI_LOOP, session);
}

export { LS_MINI_VOLUME, LS_MINI_LOOP };
