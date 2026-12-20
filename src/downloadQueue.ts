import type { DuplicateDownloadChoice } from "./components/DuplicateDownloadDialog";
import { DEFAULT_FILENAME_TEMPLATE, SAVE_AS_NEW_FILENAME_TEMPLATE } from "./duplicateDownload";
import {
  normalizeDownloadAudioFormat,
  ytdlpAudioOnlyFormat,
  ytdlpFormatFromPreferredQuality,
  ytdlpFormatFromSettings,
} from "./downloadFormat";
import { normalizeDurationSeconds } from "./components/downloader/downloaderFormat";
import type { PlaylistItem, ProgressPayload, VideoInfo } from "./types";
import type { RuforgeSettings } from "./store/types";
import type { StorageBlockReason } from "./storageFit";
import {
  effectiveDownloadSubLangs,
  normalizeBrowserContext,
  RUFORGE_INTERNAL_DIR,
} from "./store/types";

/** Match main downloader: internal vault when saveToInternal is on, else custom path. */
export function resolveDownloadOutputDir(
  saveToInternal: boolean,
  customOutputDir: string,
  internalVault: string = RUFORGE_INTERNAL_DIR,
): string {
  return saveToInternal ? internalVault : customOutputDir;
}

/** Snapshot from `get_video_info` at enqueue time; drives downloader hero while this job is active. */
export interface DownloadJobMediaSnapshot {
  title: string;
  thumbnail: string;
  duration: number;
  /** Active mode display size; derived from audio/video pair when both are known. */
  fileSizeBytes?: number | null;
  fileSizeBytesAudio?: number | null;
  fileSizeBytesVideo?: number | null;
  isPlaylist: boolean;
  playlistItems?: PlaylistItem[];
  uploader?: string | null;
  channel?: string | null;
  channelId?: string | null;
  /** Best matching video height for the chosen format, when known. */
  height?: number | null;
}

/** Rebuild hero `VideoInfo` from a cached job snapshot (no yt-dlp round-trip). */
export function downloadJobSnapshotToVideoInfo(snap: DownloadJobMediaSnapshot): VideoInfo {
  return {
    title: snap.title,
    thumbnail: snap.thumbnail,
    duration: normalizeDurationSeconds(snap.duration),
    formats: [],
    fileSizeBytes: snap.fileSizeBytes ?? null,
    fileSizeBytesAudio: snap.fileSizeBytesAudio ?? null,
    fileSizeBytesVideo: snap.fileSizeBytesVideo ?? null,
    isPlaylist: snap.isPlaylist,
    playlistItems: snap.playlistItems,
    uploader: snap.uploader ?? null,
    channel: snap.channel ?? null,
    channelId: snap.channelId ?? null,
    height: snap.height ?? null,
  };
}

export function videoInfoToDownloadJobSnapshot(
  info: VideoInfo,
  audioOnly = false,
): DownloadJobMediaSnapshot {
  const audio =
    typeof info.fileSizeBytesAudio === "number" && info.fileSizeBytesAudio > 0
      ? info.fileSizeBytesAudio
      : null;
  const video =
    typeof info.fileSizeBytesVideo === "number" && info.fileSizeBytesVideo > 0
      ? info.fileSizeBytesVideo
      : null;
  const legacy =
    typeof info.fileSizeBytes === "number" && info.fileSizeBytes > 0
      ? info.fileSizeBytes
      : null;
  const fileSizeBytesAudio = audio ?? (audioOnly ? legacy : null);
  const fileSizeBytesVideo = video ?? (!audioOnly ? legacy : null);
  const fileSizeBytes = audioOnly
    ? (fileSizeBytesAudio ?? legacy)
    : (fileSizeBytesVideo ?? legacy);
  const playlistItems = info.playlistItems?.map((item) => ({
    ...item,
    duration: normalizeDurationSeconds(item.duration),
  }));
  return {
    title: info.title,
    thumbnail: info.thumbnail ?? "",
    duration: normalizeDurationSeconds(info.duration),
    fileSizeBytes,
    fileSizeBytesAudio,
    fileSizeBytesVideo,
    isPlaylist: info.isPlaylist,
    playlistItems,
    uploader: info.uploader ?? undefined,
    channel: info.channel ?? undefined,
    channelId: info.channelId ?? undefined,
    height: info.height ?? undefined,
  };
}

/** True when activation should run a one-time `get_video_info` to fill the job row. */
export function downloadJobMediaNeedsHydration(
  m: DownloadJobMediaSnapshot | null | undefined,
): boolean {
  if (!m) return true;
  if (!String(m.title ?? "").trim()) return true;
  if (!String(m.thumbnail ?? "").trim()) return true;
  return false;
}

export type DownloadJobStatus =
  | "queued"
  | "downloading"
  | "paused"
  | "completed"
  | "failed"
  /** Hard time limit hit; batch UIs show warning and advance to the next item. */
  | "timed_out"
  /** Brief UI state before row removal when auto-skip duplicates is on and the file is in library. */
  | "skipped";

/** The job has ended one way or another; late progress or finish events for it are stale. */
export function isSettledDownloadStatus(status: DownloadJobStatus): boolean {
  return status === "completed" || status === "failed" || status === "timed_out" || status === "skipped";
}

export const LIBRARY_DUPLICATE_SKIP_MESSAGE = "Already in library";

export const DOWNLOAD_TIMED_OUT_MESSAGE =
  "Download timed out. Skipped to the next item.";

/** How long a duplicate-skipped row stays visible before removal. */
export const LIBRARY_DUPLICATE_SKIP_ROW_MS = 1800;

/** True once yt-dlp has reported real transfer/processing progress for this job. */
export function jobHasDownloadTransferStarted(job: DownloadJob): boolean {
  const p = job.progress;
  if (!p) return false;
  if (p.status === "processing") return true;
  return typeof p.percentage === "number" && p.percentage > 0;
}

/**
 * - **held** — queued before the user clicks Download; never promoted until released to auto.
 * - **auto** — eligible for pump (user started the batch or approved / resumed).
 * - **pending** — mid-active-batch add; needs Yes in row.
 * - **manual** — user declined or paused — never auto-starts.
 */
export type DownloadJobApproval = "held" | "auto" | "pending" | "manual";

export interface DownloadJobOptions {
  format: string;
  outputDir: string;
  filenameTemplate: string;
  browserCookies: string;
  cookieFile: string;
  subLangs: string;
  audioOnly: boolean;
  audioFormat: string;
  /** When true, Rust runs `extract_frames` after a successful video download. */
  autoScrubberPreviews: boolean;
  /** Sanitized subfolder for playlist batch jobs. */
  playlistOutputFolder?: string | null;
  /** The playlist's real title, kept so Queued downloads can still name it after a restart. */
  playlistTitle?: string | null;
  /** The playlist link the user pasted, so its link chip (and the X that removes the queue) survives a restart. */
  playlistSourceUrl?: string | null;
  /** 1-based playlist index for ordered filenames. */
  playlistIndex?: number | null;
  playlistIndexWidth?: number | null;
  /** When true, single-video downloads fetch YouTube comments into `{stem}.comments.json`. */
  downloadComments: boolean;
}

export interface DownloadJob {
  id: string;
  url: string;
  title?: string;
  /** Rich metadata when known at enqueue or after activation hydrate; source of truth for active-job hero. */
  metadata?: DownloadJobMediaSnapshot | null;
  status: DownloadJobStatus;
  approval: DownloadJobApproval;
  progress: ProgressPayload | null;
  error?: string | null;
  options: DownloadJobOptions;
  createdAt: number;
  /** Wall-clock anchor for watchdog (set when status becomes downloading). */
  downloadingSince?: number;
  /** When true, next start uses yt-dlp `--continue` with stored cookie opts. */
  resumeOnStart?: boolean;
  /** Bytes already on disk when this run started (resume / `.part` continue). */
  resumedBytes?: number;
  /** Highest ~3s rolling average speed seen this run (bytes/sec), after a 2s warm-up. */
  peakBps?: number;
  /** Rolling speed samples for peak tracking: `{ tMs, bps }`. */
  speedSamples?: { tMs: number; bps: number }[];
  enqueueSource?: DownloadEnqueueSource;
  /** Dev replay Mode B only: skip yt-dlp and synthetic-finish through onDownloadJobFinished. */
  devSimulateDownload?: boolean;
  /**
   * How many times this job has been attempted (1 = first try). Auto-retry sweep increments
   * this before re-queuing so the sweep can enforce the per-item attempt cap.
   */
  attemptCount?: number;
  /** Set while the estimate does not fit free disk or the vault cap; the pump skips the job. */
  storageBlock?: StorageBlockReason | null;
}

export type DownloadEnqueueSource =
  | "explorerAdd"
  | "heroClipboardPaste"
  | "heroSingleDownload"
  | "heroPlaylistDownload"
  | "heroUrlStaging"
  | "quickEnqueueClipboard"
  | "urlDrop"
  /** Music: a song downloading straight into a playlist (recommendations, screenshot import). */
  | "musicPlaylistAdd"
  /** Video Library: a video downloaded straight from a YouTube feed card. */
  | "libraryFeedAdd"
  /** Watchlist: the user queued a new upload from a followed channel. */
  | "watchlistAdd"
  /** Watchlist: a new upload queued on its own because its channel has auto-download on. */
  | "watchlistAuto"
  /** Notification feed: Retry on a failed download whose job already left the queue. */
  | "notificationRetry";

export type DownloadJobFinishedPayload = {
  jobId: string;
  success: boolean;
  error?: string;
  /** Set by Rust on IPC finish; used when the queue row was removed before this handler runs. */
  url?: string;
  /** Wall-clock or watchdog timeout; music batch shows warning UI and continues. */
  timedOut?: boolean;
  /** Muxed output file when Rust resolved one at success; omitted when unknown. */
  outputPath?: string;
};

export { DEFAULT_MAX_CONCURRENT_DOWNLOADS } from "./store/types";

export function createDownloadJobId(): string {
  return `dl-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Fingerprint for memoizing queue list order while ignoring progress/metadata churn.
 * Multiset of `(id, createdAt)` changes on enqueue/remove; physical id tail changes on
 * `reorderDownloadJobs` so UI order stays aligned with `promoteEligibleJobs` traversal.
 */
export function downloadJobsQueueOrderFingerprint(jobs: DownloadJob[]): string {
  if (jobs.length === 0) return "";
  const multiset = jobs
    .map((j) => `${j.id}:${j.createdAt}`)
    .sort()
    .join("|");
  const physical = jobs.map((j) => j.id).join("\x1f");
  return `${multiset}\x1e${physical}`;
}

export function patchDownloadJobOptionsForAudio(
  options: DownloadJobOptions,
  audioOnly: boolean,
  settings: RuforgeSettings,
): DownloadJobOptions {
  return {
    ...options,
    audioOnly,
    format: audioOnly
      ? ytdlpAudioOnlyFormat()
      : ytdlpFormatFromPreferredQuality(settings.preferredQuality),
    subLangs: audioOnly ? "" : effectiveDownloadSubLangs(settings),
    audioFormat: normalizeDownloadAudioFormat(settings.downloadAudioFormat),
    autoScrubberPreviews:
      !audioOnly && settings.autoDownloadScrubberPreviews !== false,
    downloadComments:
      !audioOnly && settings.downloadComments === true,
  };
}

/** Refresh subtitle/scrubber opts on queued rows when Downloads settings change. */
export function patchDownloadJobOptionsFromSettings(
  options: DownloadJobOptions,
  settings: RuforgeSettings,
): DownloadJobOptions {
  const subLangs = options.audioOnly ? "" : effectiveDownloadSubLangs(settings);
  const autoScrubberPreviews =
    !options.audioOnly && settings.autoDownloadScrubberPreviews !== false;
  const downloadComments =
    !options.audioOnly && settings.downloadComments === true;
  if (
    options.subLangs === subLangs &&
    options.autoScrubberPreviews === autoScrubberPreviews &&
    options.downloadComments === downloadComments
  ) {
    return options;
  }
  return { ...options, subLangs, autoScrubberPreviews, downloadComments };
}

/** Cookie context for yt-dlp metadata simulate and download (matches `DownloadOptions`). */
export function cookieContextFromSettings(
  settings: Pick<RuforgeSettings, "browserContext" | "cookieFile">,
): Pick<DownloadJobOptions, "browserCookies" | "cookieFile"> {
  const ctx = normalizeBrowserContext(settings.browserContext);
  return {
    browserCookies: ctx === "custom" ? "" : ctx,
    cookieFile: ctx === "custom" ? settings.cookieFile : "",
  };
}

export function buildDownloadJobOptions(
  settings: RuforgeSettings,
  outputDir: string,
  choice: DuplicateDownloadChoice = "replace",
): DownloadJobOptions {
  const filenameTemplate =
    choice === "create_new"
      ? SAVE_AS_NEW_FILENAME_TEMPLATE
      : DEFAULT_FILENAME_TEMPLATE;
  const audioOnly = settings.downloadAudioOnly === true;
  const cookies = cookieContextFromSettings(settings);
  return patchDownloadJobOptionsForAudio(
    {
      format: ytdlpFormatFromSettings(settings),
      outputDir,
      filenameTemplate,
      browserCookies: cookies.browserCookies,
      cookieFile: cookies.cookieFile,
      subLangs: "",
      audioOnly: false,
      audioFormat: normalizeDownloadAudioFormat(settings.downloadAudioFormat),
      autoScrubberPreviews: settings.autoDownloadScrubberPreviews !== false,
      downloadComments: settings.downloadComments === true,
    },
    audioOnly,
    settings,
  );
}

export function toInvokeDownloadOptions(opts: DownloadJobOptions) {
  return {
    format: opts.format,
    output_dir: opts.outputDir,
    filename_template: opts.filenameTemplate,
    browser_cookies: opts.browserCookies,
    cookie_file: opts.cookieFile,
    sub_langs: opts.subLangs,
    audio_only: opts.audioOnly,
    audio_format: opts.audioFormat,
    auto_scrub_previews: opts.autoScrubberPreviews !== false,
    playlist_output_folder: opts.playlistOutputFolder ?? null,
    playlist_index: opts.playlistIndex ?? null,
    playlist_index_width: opts.playlistIndexWidth ?? null,
    download_comments: opts.downloadComments === true,
  };
}

export type PlaylistBatchEnqueueMeta = {
  title?: string;
  approval?: "auto" | "pending" | "held";
  playlistOutputFolder?: string;
  playlistTitle?: string;
  playlistSourceUrl?: string;
  playlistIndex?: number;
  playlistIndexWidth?: number;
  enqueueSource?: DownloadEnqueueSource;
};

/** Where a job's file lands: its playlist folder, or "" for a plain single. */
export function downloadJobDestinationKey(options: Pick<DownloadJobOptions, "playlistOutputFolder">): string {
  return options.playlistOutputFolder?.trim() ?? "";
}
