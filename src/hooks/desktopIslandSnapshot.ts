import type { getCachedAudioOutputDevices } from "@/audioOutputDevices";
import type { LoopMode } from "@/playbackLoopStorage";
import { primaryArtist, rawArtistFromFile } from "@/components/music/musicArtist";
import type { DynamicIslandContent } from "@/components/island/DynamicIsland";
import type { useCurrentActivity } from "@/hooks/useCurrentActivity";
import type { IslandSkipDir } from "@/components/island/islandSkipMotion";
import type { DesktopIslandStatePayload } from "@/lib/desktopIslandBridge";
import { takeIslandSkipDirForBridge } from "@/lib/islandSkipDirection";
import { getMainPlaybackBridge } from "@/lib/mainPlaybackBridge";

type MusicSnapshot = Pick<DesktopIslandStatePayload, "content" | "renderState" | "filePath">;

export function buildMusicSnapshot(
  activity: ReturnType<typeof useCurrentActivity>,
  settingsAccent: string,
  volume: number,
  isMuted: boolean,
  loopMode: LoopMode,
  audioOutputDeviceId: string,
  audioOutputDevices: ReturnType<typeof getCachedAudioOutputDevices>,
): MusicSnapshot | null {
  if (
    !activity.hasSession ||
    activity.isStub ||
    (activity.renderState !== "main-music" && activity.renderState !== "main-video")
  ) {
    return null;
  }

  const playback = getMainPlaybackBridge();
  const livePaused = playback?.paused ?? activity.paused;
  const liveCurrentTime = playback?.currentTime ?? activity.currentTime;
  const liveDuration = activity.duration > 0 ? activity.duration : (playback?.duration ?? 0);
  const title = activity.file?.name ?? "Unknown";
  const subtitle =
    activity.file && activity.renderState === "main-music"
      ? primaryArtist(rawArtistFromFile(activity.file)) || null
      : null;
  const progress =
    liveDuration > 0 ? Math.min(100, (liveCurrentTime / liveDuration) * 100) : 0;

  return {
    renderState: activity.renderState,
    filePath: activity.file?.path ?? null,
    content: {
      coverSrc: activity.coverSrc,
      trackKey: activity.file?.path ?? "",
      title,
      subtitle,
      stubLabel: null,
      paused: livePaused,
      waveformPaused: livePaused,
      accentColor: settingsAccent,
      currentTime: liveCurrentTime,
      duration: liveDuration,
      progress,
      showTrackSkip: activity.renderState === "main-music",
      showExpandedControls: true,
      hasPrev: Boolean(playback?.hasPrevInQueue),
      hasNext: Boolean(playback?.hasNextInQueue),
      isStub: false,
      canSeek: Boolean(playback?.seek) && liveDuration > 0,
      isMuted,
      volume,
      loopMode,
      audioOutputDeviceId,
      audioOutputDevices,
    },
  };
}

export function emptyContent(accentColor: string): DynamicIslandContent {
  return {
    coverSrc: null,
    trackKey: "",
    title: "",
    subtitle: null,
    stubLabel: null,
    paused: true,
    waveformPaused: true,
    accentColor,
    currentTime: 0,
    duration: 0,
    progress: 0,
    showTrackSkip: false,
    showExpandedControls: false,
    hasPrev: false,
    hasNext: false,
    isStub: false,
    canSeek: false,
    isMuted: false,
    volume: 1,
    loopMode: "off",
    audioOutputDeviceId: "",
    audioOutputDevices: [],
  };
}

export function attachSkipDirForTrackChange(
  payload: DesktopIslandStatePayload,
  lastPushedTrackKeyRef: { current: string | null },
): DesktopIslandStatePayload {
  const trackKey = payload.content.trackKey;
  const trackChanged = Boolean(trackKey) && trackKey !== lastPushedTrackKeyRef.current;
  if (!trackChanged) {
    return { ...payload, skipDir: undefined };
  }
  const skipDir: IslandSkipDir = takeIslandSkipDirForBridge();
  lastPushedTrackKeyRef.current = trackKey;
  return { ...payload, skipDir };
}
