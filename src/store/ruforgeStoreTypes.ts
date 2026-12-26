import type { GalleryEntry, MediaFile, PlaylistCollection, ProgressPayload, VideoInfo } from "../types";
import type { ExportBundleProgressPayload, ExportOutcome, ExportPanelPreset } from "../lib/exportTypes";
import type { ActivityHandoffSnapshot, ActivityHandoffState, ActivityOwner, MiniSurface } from "../lib/activityTypes";
import type { MusicQueueSource } from "../components/music/musicQueueSource";
import type { SponsorBlockSkipCategory } from "../sponsorBlock";
import type { VirtualPlaylistRecord } from "../virtualPlaylists";
import type { DownloadQueueSlice } from "./downloadQueueSlice";
import type {
  ActiveTab,
  BrowseTab,
  GalleryFilter,
  LoopMode,
  MusicDetail,
  MusicView,
  NavMode,
  RuforgeSettings,
  SettingsTab,
  YouTubeExplorerProfile,
  YoutubeSessionStatus,
} from "./types";

export type RuforgeNotificationAction = { label: string; run: () => void };

export type RuforgeNotification = {
  id: number;
  message: string;
  type?: "info" | "error" | "progress" | "warning";
  action?: RuforgeNotificationAction;
};

type GalleryContextMenuState = {
  path: string;
  x?: number;
  y?: number;
  /** Playlist (and legacy) floating popover. Media cards use in-card Morph instead. */
  floating?: boolean;
} | null;

export interface PlaybackSlice {
  /** Main-window player; `volume` / `loopMode` mirror flat LS keys read by MiniPlayer. */
  playingFile: MediaFile | null;
  /** Set when playback hands off to a mini webview; drives activity island stub state. */
  activityOwner: ActivityOwner | null;
  activityHandoff: ActivityHandoffState | null;
  folderAudioPlaylist: MediaFile[];
  /**
   * True after endless autoplay has extended `folderAudioPlaylist`.
   * Blocks using that live list as the endless candidate pool.
   */
  musicEndlessExtended: boolean;
  /**
   * Index in `folderAudioPlaylist` where endless picks begin.
   * Null until the first endless stage/append.
   */
  musicEndlessFromIndex: number | null;
  /**
   * Play-time queue origin for "Next from:" (null = unknown → "Next up").
   * Cleared only by a new user-initiated play or stop; skip/advance keep it.
   */
  musicQueueSource: MusicQueueSource | null;
  /**
   * Sticky music shuffle (Spotify-like). Survives track changes; off→on reshuffles.
   * Flat LS key, same idea as loopMode.
   */
  musicShuffleOn: boolean;
  /**
   * Unshuffled context order for the current play source.
   * Used to restore sequential order when shuffle turns off.
   */
  musicShuffleBasePlaylist: MediaFile[];
  /**
   * Manual queue paths (FIFO). Drained before effectivePlaylist advances.
   * Paths only — resolved to MediaFile on playback by useMusicPlayback.
   */
  manualQueue: string[];
  /** Rises when the user adds songs to the queue, so the queue icon can play it. Not persisted. */
  queueAdds: number;
  /** True when the currently-playing track came from manualQueue (not effectivePlaylist). */
  playingFromManualQueue: boolean;
  /**
   * effectivePlaylist index captured when a manual-queue track started playing.
   * Used by skipPrev so "prev" goes back into the real playlist, not the manual item.
   */
  manualQueueContextIndex: number | null;
  /** Identity keys for liked tracks (`musicLikedTracks` localStorage). */
  musicLikedKeys: string[];
  volume: number;
  isMuted: boolean;
  loopMode: LoopMode;
  /** One-shot resume position (seconds) after mini → main handoff. */
  playerResumeAt: number | null;
  /** Video session parked when music claims playback over in-progress video. */
  parkedVideoFile: MediaFile | null;
  parkedVideoAt: number | null;
  /** One-shot resume after music-mini → main handoff. */
  musicPlayerResume: {
    currentTime: number;
    paused: boolean;
    playbackSpeed: number;
  } | null;

  setPlayingFile: (file: MediaFile | null) => void;
  setActivityHandoff: (owner: ActivityOwner, snapshot: ActivityHandoffSnapshot) => void;
  syncActivityHandoff: (
    surface: MiniSurface,
    snapshot: ActivityHandoffSnapshot,
  ) => void;
  clearActivityHandoff: () => void;
  clearPlayerResumeAt: () => void;
  clearMusicPlayerResume: () => void;
  setFolderAudioPlaylist: (files: MediaFile[]) => void;
  setMusicQueueSource: (source: MusicQueueSource | null) => void;
  /** Apply an endless stage/append: extend playlist and record endless tail start. */
  applyMusicEndlessAdvance: (
    playlistAfter: MediaFile[],
    endlessFromIndex: number,
  ) => void;
  /** Append a path to the manual queue (deduped; ignored if already present). */
  enqueueManualQueue: (path: string) => void;
  /** Remove a single path from the manual queue. */
  removeManualQueue: (path: string) => void;
  /** Replace manual queue order (e.g. drag-reorder); dedupes while preserving order. */
  setManualQueueOrder: (paths: string[], added?: boolean) => void;
  /** Empty the manual queue entirely. */
  clearManualQueue: () => void;
  /**
   * Called by useMusicPlayback when a manual-queue item starts playing.
   * Shifts the path off the front of the queue and stores the context index.
   */
  applyManualQueueAdvance: (contextIndex: number | null) => void;
  /**
   * Called by useMusicPlayback when the track playing from the manual queue
   * is cleared (playback ends without a next track, or user picks something else).
   */
  clearManualQueuePlayingState: () => void;
  toggleMusicLike: (file: MediaFile) => void;
  setVolume: (v: number) => void;
  setMuted: (muted: boolean) => void;
  setLoopMode: (mode: LoopMode) => void;
  cycleLoopMode: () => void;
  setMusicShuffleOn: (on: boolean) => void;
  toggleMusicShuffle: () => void;
  stopPlayback: () => void;

  handlePlayFile: (
    file: MediaFile,
    playlist?: MediaFile[],
    source?: MusicQueueSource | null,
  ) => Promise<void>;
  playMusicQueue: (
    file: MediaFile,
    playlist: MediaFile[],
    source: MusicQueueSource | null,
    opts?: { shuffle?: boolean },
  ) => void;
  handlePlayFolderNeighbor: (file: MediaFile, opts?: { clearSessionLoop?: boolean }) => void;
  handlePlayPlaylist: (
    files: MediaFile[],
    shuffle?: boolean,
    source?: MusicQueueSource | null,
  ) => void;
}

export interface PopOutSlice {
  handlePopOut: (
    startTime?: number,
    opts?: { paused?: boolean; playbackSpeed?: number },
  ) => Promise<void>;
  handlePopOutMusic: (
    startTime?: number,
    opts?: { paused?: boolean; playbackSpeed?: number },
  ) => Promise<void>;
}

export interface VirtualPlaylistSlice {
  /** Raw virtual playlist records (Music reads `kind`, order, and missing items from here). */
  virtualPlaylistRecords: VirtualPlaylistRecord[];

  /** Re-merge localStorage virtual playlists into `entries` (and refresh `selectedPlaylist`). */
  refreshVirtualPlaylists: () => void;
  createVirtualPlaylist: (title: string, seedPaths?: string[], opts?: { gameId?: string }) => string;
  deleteVirtualPlaylist: (id: string) => boolean;
  renameVirtualPlaylist: (id: string, title: string) => void;
  addToVirtualPlaylist: (id: string, paths: string[]) => void;
  removeFromVirtualPlaylist: (id: string, path: string) => void;
  removePathsFromVirtualPlaylist: (id: string, paths: string[]) => void;
  reorderVirtualPlaylist: (id: string, fromIndex: number, toIndex: number) => void;
  reorderVirtualPlaylistByPath: (id: string, fromPath: string, toPath: string) => void;
  /** Creates "My Playlist #N" in Music, seeded with `seedPaths`. Returns the new id. */
  createMusicPlaylist: (seedPaths?: string[], title?: string) => string;
  /** Title and Spotify-style description, from the playlist's Edit details dialog. */
  updateVirtualPlaylistDetails: (id: string, details: { title: string; description: string }) => void;
  moveVirtualPlaylistItem: (id: string, path: string, where: "top" | "bottom") => void;
  setVirtualPlaylistThumbnail: (id: string, path: string | null) => void;
  toggleWatchLater: (path: string) => boolean;
  isInWatchLater: (path: string) => boolean;
  listVirtualPlaylistRecords: () => VirtualPlaylistRecord[];
}

export interface GallerySlice {
  /** Gallery slice (not persisted). Library list from Rust `get_library_snapshot`. */
  entries: GalleryEntry[];
  /** Bumps when `entries` is replaced from a successful on-disk gallery scan (`fetchEntries`). */
  libraryScanRevision: number;
  galleryLoading: boolean;
  /** True once a `fetchEntries` scan has finished, failed or not; single-entry edits never set it. */
  libraryScanned: boolean;
  /** True after Rust has published a desktop library snapshot (`LibrarySnapshot.ready`). */
  galleryDesktopReady: boolean;
  extractingByPath: Record<string, boolean>;
  activeMenu: GalleryContextMenuState;

  fetchEntries: (opts?: {
    /**
     * When true, sets `galleryLoading` true before awaiting scans.
     * When false, does not touch loading at start (caller may already show a spinner).
     * Clearing `galleryLoading` is not gated by this flag: only the latest in-flight fetch
     * clears it (see `galleryFetchToken` in `fetchEntries`).
     */
    manageLoadingStart?: boolean;
    skipPosterBackfill?: boolean;
    skipScrubBackfill?: boolean;
    posterEpoch?: number;
    scrubEpoch?: number;
    /** Full-tree duplicate download cleanup before scan (e.g. after library migration). */
    sweepDuplicates?: boolean;
    /**
     * When true and a cold gallery fetch is in flight, join that promise instead of
     * bumping `galleryFetchToken` (used by quiet remounts and `library-changed`).
     */
    joinColdInFlight?: boolean;
    /** Force Rust to walk/reindex instead of serving the published desktop snapshot. */
    forceReindex?: boolean;
    /**
     * Quiet view-mount refresh: leave `entries` untouched when the snapshot matches the last
     * one applied, so showing a kept-alive mode shell does not re-render every library consumer.
     */
    skipIfUnchanged?: boolean;
  }) => Promise<void>;
  /**
   * Media/Music mount policy: first call this session runs a cold scan with poster/scrub
   * backfill; later mounts serve store data and quiet-reindex without spinner or backfill.
   * `forceCold` (e.g. libraryScanDirs changed) always takes the cold path.
   */
  ensureGalleryOnViewMount: (opts?: { forceCold?: boolean }) => Promise<void>;
  removeGalleryEntryByPath: (path: string) => void;
  upsertGalleryMediaFile: (file: MediaFile) => void;
  invalidateEntries: (opts?: { silent?: boolean; sweepDuplicates?: boolean }) => Promise<void>;
  setGalleryActiveMenu: (menu: GalleryContextMenuState) => void;
  addGalleryExtractingPath: (path: string) => void;
  removeGalleryExtractingPath: (path: string) => void;
  /** @deprecated Prefer add/remove; clears all when null. */
  setGalleryExtractingPath: (path: string | null) => void;
}

export interface RuforgeStore
  extends DownloadQueueSlice,
    PlaybackSlice,
    PopOutSlice,
    VirtualPlaylistSlice,
    GallerySlice {
  settings: RuforgeSettings;
  outputDir: string;
  saveToInternal: boolean;
  /** Rust-owned internal vault path (always scanned). */
  internalVault: string;
  /** Extra folders scanned for the library (internal vault is always included). */
  libraryScanDirs: string[];
  isSidebarExpanded: boolean;
  navMode: NavMode;
  musicView: MusicView;
  musicDetail: MusicDetail | null;
  storageStats: { total_bytes: number; file_count: number } | null;

  activeTab: ActiveTab;
  /** Where leaving the player goes back to: the library or the Games view a video was opened from. */
  browseTab: BrowseTab;
  /** Settings is a centered overlay; does not replace the underlying tab. */
  settingsOpen: boolean;
  /** Download hero is a large overlay; library (or explorer) stays the underlying tab. */
  downloaderOpen: boolean;
  settingsTab: SettingsTab;
  galleryFilter: GalleryFilter;
  /** 0–1 Video Library tab chrome reveal (throttled from MediaView scroll; not raw scrollTop). */
  galleryScrollChrome: number;
  selectedPlaylist: PlaylistCollection | null;
  isSearchExpanded: boolean;
  searchValue: string;
  lastExplorerUrl: string;
  /** A page the app asked Explorer to open; wins over the webview's own URL until it has loaded. */
  explorerNavTarget: string | null;
  /** Explorer downloads get tagged to this game until the scope ends. */
  explorerGameScope: { gameId: string } | null;
  youtubeSessionStatus: YoutubeSessionStatus;
  /** Display profile (live probe or cache); null when signed-out. */
  youtubeExplorerProfile: YouTubeExplorerProfile | null;

  notifications: RuforgeNotification[];

  /** Downloader slice (not persisted). */
  url: string;
  /** Where the hero URL last came from (paste vs explorer add). */
  urlSourceHint: "clipboard" | "explorer" | "drop" | null;
  /** True while Replace/Cancel duplicate dialog is open (`DuplicateDownloadDialog`). */
  downloaderDuplicateDialogOpen: boolean;
  /** True while Download was clicked and the start is still waiting on metadata or the duplicate check. */
  downloaderStartArmed: boolean;
  metadataLoading: boolean;
  downloading: boolean;
  progress: ProgressPayload | null;
  videoInfo: VideoInfo | null;
  /** Normalized URL last successfully fetched into `videoInfo` (hero metadata). */
  videoInfoUrl: string | null;
  /** `settings.preferredQuality` used for the last hero fetch (refetch when this changes). */
  videoInfoPreferredQuality: string | null;
  metadataError: string | null;
  isFocused: boolean;
  cleanupModalOpen: boolean;

  exportPanelOpen: boolean;
  exportPanelPreset: ExportPanelPreset | null;
  exportInFlight: boolean;
  exportProgress: ExportBundleProgressPayload | null;
  exportOutcome: ExportOutcome | null;

  updateSetting: (key: keyof RuforgeSettings, value: RuforgeSettings[keyof RuforgeSettings]) => Promise<void>;
  /** Atomic increment for SponsorBlock learning counters (avoids stale closure races). */
  bumpSponsorBlockStat: (
    cat: SponsorBlockSkipCategory,
    field: "appearances" | "manualSkips" | "undoSignals",
  ) => void;
  mergeHardwareAccelerationFromBackend: (hw: boolean) => void;
  mergeShowDebuggingSettingsFromBackend: (showDebugging: boolean) => void;

  setOutputDir: (dir: string) => void;
  addLibraryScanDir: (dir: string) => void;
  removeLibraryScanDir: (dir: string) => void;
  handleSetSaveToInternal: (val: boolean) => void;
  toggleSidebar: () => void;
  setSidebarCollapsedByResize: () => void;
  cycleNavMode: () => void;
  setNavMode: (mode: NavMode) => void;
  setMusicView: (view: MusicView) => void;
  openMusicArtist: (key: string) => void;
  openMusicAlbum: (artistKey: string, key: string) => void;
  openMusicSong: (path: string) => void;
  openMusicLiked: (opts?: { backTo?: "profile" }) => void;
  openMusicPlaylist: (id: string) => void;
  /** Music mode + listening stats (profile destination for the YouTube account chip). */
  openProfilePage: () => void;
  openMusicStats: (opts?: { backTo?: "profile" }) => void;
  closeMusicDetail: () => void;
  refreshStorageStats: () => Promise<void>;
  openAuthorizeCleanupModal: () => Promise<void>;
  closeAuthorizeCleanupModal: () => void;

  openExportPanel: (preset: ExportPanelPreset) => void;
  closeExportPanel: () => void;
  setExportInFlight: (v: boolean) => void;
  setExportProgress: (p: ExportBundleProgressPayload | null) => void;
  setExportOutcome: (o: ExportOutcome | null) => void;
  resetExportOutcome: () => void;

  setActiveTab: (tab: ActiveTab) => void;
  openSettings: () => void;
  closeSettings: () => void;
  openDownloader: () => void;
  closeDownloader: () => void;
  setSettingsTab: (tab: SettingsTab) => void;
  setGalleryFilter: (f: GalleryFilter) => void;
  setGalleryScrollChrome: (n: number) => void;
  setSelectedPlaylist: (p: PlaylistCollection | null) => void;
  setIsSearchExpanded: (v: boolean | ((p: boolean) => boolean)) => void;
  setSearchValue: (v: string) => void;
  setLastExplorerUrl: (url: string) => void;
  setExplorerNavTarget: (url: string | null) => void;
  setExplorerGameScope: (scope: { gameId: string } | null) => void;
  setYoutubeProfileSession: (session: {
    status: YoutubeSessionStatus;
    profile: YouTubeExplorerProfile | null;
  }) => void;

  notify: (
    message: string,
    type?: RuforgeNotification["type"],
    action?: RuforgeNotificationAction,
  ) => number;
  updateNotification: (id: number, message: string) => void;
  dismissNotification: (id: number) => void;

  setDownloaderUrl: (url: string) => void;
  setDownloaderUrlSourceHint: (hint: RuforgeStore["urlSourceHint"]) => void;
  setDownloaderDuplicateDialogOpen: (v: boolean) => void;
  setDownloaderStartArmed: (v: boolean) => void;
  setDownloaderMetadataLoading: (v: boolean) => void;
  setDownloading: (v: boolean) => void;
  setDownloadProgress: (p: ProgressPayload | null) => void;
  setVideoInfo: (
    info: VideoInfo | null,
    meta?: { sourceUrl?: string; preferredQuality?: string },
  ) => void;
  setMetadataError: (err: string | null) => void;
  setDownloaderUrlFocused: (v: boolean) => void;
  resetDownloader: () => void;
}
