import { DOWNLOAD_AUDIO_FORMAT_OPTIONS } from "@/downloadFormat";
import { buildEntireLibraryExportPreset } from "@/lib/exportSelection";
import { isLinuxPlatform } from "@/platformPaths";
import { useRuforgeStore } from "@/store/ruforgeStore";
import { DOWNLOAD_SUBTITLE_LANG_PRESETS, downloadSubtitleLangLabel } from "@/store/types";
import { useWatchlistStore } from "@/watchlist/watchlistStore";
import { setCheckInterval } from "@/watchlist/watchlistActions";
import {
  CHECK_INTERVAL_OPTIONS,
  DEFAULT_CHECK_INTERVAL_MIN,
  checkIntervalLabel,
  openChannelsManager,
} from "@/watchlist/watchlistSettings";
import { BrandIcon } from "../../icons/BrandIcon";
import { ConcurrentDownloadsControl } from "../ConcurrentDownloadsControl";
import { concurrentDownloadsHint } from "../concurrentDownloadsHint";
import { MusicSettingItems } from "../MusicSettingItems";
import { PlaylistWatchSettingItem } from "../PlaylistWatchSettingItem";
import { SettingItem, SettingsSection } from "../settingsChrome";
import { SettingsActionRow } from "../SettingsButton";
import { SettingsSelect, type SelectOption } from "../SettingsSelect";
import { labelOptions } from "../labelOptions";
import { SettingSwitch } from "../SettingSwitch";
import { DownloadLocationSection } from "./DownloadLocationSection";
import { DownloadToolsSection } from "./DownloadToolsSection";
import { LinuxToolsSection } from "../LinuxToolsSection";
import { SettingsTabGroup } from "./SettingsTabGroup";

const BATCH_DELAY_OPTIONS: readonly SelectOption<number>[] = [
  { label: "Off", value: 0 },
  { label: "0.5 s", value: 500 },
  { label: "1 s", value: 1000 },
  { label: "2 s", value: 2000 },
  { label: "3 s", value: 3000 },
  { label: "5 s", value: 5000 },
];

const AUDIO_FORMAT_OPTIONS: readonly SelectOption<string>[] = DOWNLOAD_AUDIO_FORMAT_OPTIONS.map(
  (f) => ({ value: f, label: f.toUpperCase() }),
);

const QUALITY_OPTIONS = labelOptions(["4K (2160p)", "1080p (HD)", "720p", "Best Available"]);

const SUBTITLE_LANG_OPTIONS: readonly SelectOption<string>[] = DOWNLOAD_SUBTITLE_LANG_PRESETS.map(
  (p) => ({ value: p.ytdlp, label: p.label }),
);

const CHECK_INTERVAL_SELECT_OPTIONS: readonly SelectOption<number>[] = CHECK_INTERVAL_OPTIONS.map(
  (o) => ({ value: o.minutes, label: o.label }),
);

const VIDEO_ONLY_NOTE = "Saved for video downloads. Not used while Download audio only is on.";

export function DownloadsTab() {
  const settings = useRuforgeStore((s) => s.settings);
  const updateSetting = useRuforgeStore((s) => s.updateSetting);
  const notify = useRuforgeStore((s) => s.notify);
  const openExportPanel = useRuforgeStore((s) => s.openExportPanel);
  const intervalMin = useWatchlistStore((s) => s.snapshot?.checkIntervalMin ?? DEFAULT_CHECK_INTERVAL_MIN);
  const channelCount = useWatchlistStore((s) => s.snapshot?.channels.length ?? 0);
  const audioOnly = settings.downloadAudioOnly;
  const subtitleLangs = settings.downloadSubtitleLangs ?? "en.*";
  const batchDelayMs = settings.downloadJobStartDelayMs ?? 0;

  const openExport = () => {
    const preset = buildEntireLibraryExportPreset(useRuforgeStore.getState().entries);
    if (preset) openExportPanel(preset);
    else notify("Library is empty. Scan or download first.", "warning");
  };

  return (
    <SettingsTabGroup tab="downloads">
      <DownloadLocationSection />
      <SettingsSection title="Audio">
        <SettingSwitch
          setting="downloadAudioOnly"
          title="Download audio only"
          description="Saves just the audio. You still get the thumbnail and info in your library."
        />
        <SettingSwitch
          setting="rememberAudioOnlyDefault"
          title="Remember queue audio choice"
          description="Turning Audio on or off for a download also sets it for new ones."
        />
        {audioOnly && (
          <SettingItem
            title="Audio format"
            description={
              isLinuxPlatform()
                ? "The file type audio downloads save as. Opus plays without the codec pack."
                : "The file type audio downloads save as."
            }
            control={
              <SettingsSelect
                value={settings.downloadAudioFormat ?? "m4a"}
                options={AUDIO_FORMAT_OPTIONS}
                ariaLabel="Audio format"
                onChange={(f) => void updateSetting("downloadAudioFormat", f)}
              />
            }
          />
        )}
      </SettingsSection>
      <SettingsSection title="Video & Quality">
        <SettingItem
          title="Preferred Quality"
          description={
            audioOnly
              ? "Used when audio-only is off. Video quality is ignored while audio-only is enabled."
              : "Default video quality for new downloads."
          }
          active={!audioOnly}
          control={
            <SettingsSelect
              value={settings.preferredQuality}
              options={QUALITY_OPTIONS}
              ariaLabel="Preferred quality"
              onChange={(q) => void updateSetting("preferredQuality", q)}
            />
          }
        />
        <SettingItem
          title="Concurrent downloads"
          description={concurrentDownloadsHint(settings.maxConcurrentDownloads)}
          control={
            <ConcurrentDownloadsControl
              concurrency={settings.maxConcurrentDownloads}
              onChange={(n) => void updateSetting("maxConcurrentDownloads", n)}
            />
          }
        />
        <SettingItem
          title="Batch start delay"
          description={
            batchDelayMs === 0
              ? "No delay between job starts in a batch. Enable to reduce rate-limiting risk for large music playlist grabs."
              : `${batchDelayMs} ms between each job start when batch-enqueueing (e.g. music playlists).`
          }
          control={
            <SettingsSelect
              value={batchDelayMs}
              options={BATCH_DELAY_OPTIONS}
              ariaLabel="Batch start delay"
              onChange={(ms) => void updateSetting("downloadJobStartDelayMs", ms)}
            />
          }
        />
        <SettingSwitch
          setting="downloadSubtitles"
          title="Download Subtitles"
          muted={audioOnly}
          description={
            audioOnly
              ? VIDEO_ONLY_NOTE
              : settings.downloadSubtitles
                ? `yt-dlp fetches: ${downloadSubtitleLangLabel(subtitleLangs)}. Player shows only sidecar files on disk.`
                : "Subtitle sidecars are not downloaded with new videos."
          }
        />
        {settings.downloadSubtitles && (
          <SettingItem
            title="Subtitle Languages"
            description={
              audioOnly
                ? "Applies when you download video (audio-only mode skips subs)."
                : "Passed to yt-dlp --sub-langs for manual and auto captions."
            }
            active={!audioOnly}
            control={
              <SettingsSelect
                value={subtitleLangs}
                options={SUBTITLE_LANG_OPTIONS}
                ariaLabel="Subtitle languages"
                fallbackLabel={downloadSubtitleLangLabel(subtitleLangs)}
                onChange={(langs) => void updateSetting("downloadSubtitleLangs", langs)}
              />
            }
          />
        )}
        <SettingSwitch
          setting="autoDownloadScrubberPreviews"
          title="Auto scrubber previews"
          muted={audioOnly}
          description={
            audioOnly
              ? VIDEO_ONLY_NOTE
              : settings.autoDownloadScrubberPreviews
                ? "Sprite sheets for the player scrubber are built after each video download and for library videos still missing previews."
                : "Use Generate Previews in the library to build scrubber sprites manually."
          }
        />
        <SettingSwitch
          setting="downloadComments"
          title="Download comments"
          muted={audioOnly}
          description={
            audioOnly
              ? VIDEO_ONLY_NOTE
              : settings.downloadComments
                ? "Single-video downloads archive YouTube comments to a sidecar on disk. The player reads from disk when present, or fetches once from YouTube if missing and a source URL is available."
                : "Comment sidecars are not fetched with new single-video downloads."
          }
        />
        <SettingSwitch
          setting="skipDuplicatesAutomatically"
          title="Skip Duplicates"
          description="Won't download something that's already in your library."
        />
        <SettingSwitch
          setting="autoDownloadPlayingSongs"
          title="Auto-save Playing Songs"
          description="Automatically queues the song you're listening to in YouTube Music for smoother downloads."
        />
        <SettingSwitch
          setting="autoDownloadWatchedVideos"
          anchor="auto-save-videos"
          title="Auto-save Watched Videos"
          description="Queues a video after you watch it for 15 seconds in the YouTube tab."
        />
        <MusicSettingItems />
        <SettingSwitch
          setting="showYoutubeFeedInLibrary"
          defaultOn
          title="YouTube feed in Video Library"
          icon={<BrandIcon name="youtube" />}
          description="Mixes your YouTube home feed in with your downloads so you can grab videos here."
        />
      </SettingsSection>
      <SettingsSection title="Notifications" keywords="follow subscribe channel watchlist new uploads bell">
        <SettingSwitch
          setting="watchlistAlerts"
          defaultOn
          title="New upload alerts"
          description="Lets you know when a channel you follow posts something new."
        />
        <PlaylistWatchSettingItem />
        <SettingItem
          title="Check followed channels"
          description="How often RuForge looks for new uploads from channels you follow."
          control={
            <SettingsSelect
              value={intervalMin}
              options={CHECK_INTERVAL_SELECT_OPTIONS}
              ariaLabel="Check followed channels"
              fallbackLabel={checkIntervalLabel(intervalMin)}
              onChange={(minutes) =>
                setCheckInterval(minutes).catch(() => notify("Could not change the check interval."))
              }
            />
          }
        />
        <SettingsActionRow
          title="Followed channels"
          description={`Following ${channelCount} ${channelCount === 1 ? "channel" : "channels"}. Add, remove and set auto-download in the bell's Channels tab.`}
          action="Manage"
          onAction={openChannelsManager}
        />
      </SettingsSection>
      <DownloadToolsSection />
      <LinuxToolsSection />
      <SettingsSection title="Export" keywords="usb drive removable title bar titlebar">
        <SettingsActionRow
          title="Export media bundle"
          description="Copies your library to a folder or USB drive."
          action="Export"
          onAction={openExport}
        />
        <SettingSwitch
          setting="showExportInTitlebar"
          title="Export button in title bar"
          description="Adds a button next to the bell for quickly exporting your library to a USB drive."
        />
      </SettingsSection>
    </SettingsTabGroup>
  );
}
