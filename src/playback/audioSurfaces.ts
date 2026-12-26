/**
 * Every source file that creates a media element, and how its sound gets volume, leveling and the
 * equalizer. `tests/playback/equalizer/audioSurfaces.test.ts` fails when a file that makes an element is missing
 * here, so a new surface has to be decided on purpose. Keep docs/agents/audio-surfaces.md in step.
 */

export type AudioSurface = {
  /** Path from the repo root, forward slashes. */
  file: string;
  volume: string;
  leveling: string;
  eq: string;
  /** Set when the file's elements are never audible or not ours to process. */
  exempt?: string;
};

export const AUDIO_SURFACES: readonly AudioSurface[] = [
  {
    file: "src/playback/MainPlaybackHost.tsx",
    volume: "applyMediaOutputState via useMusicPlayback (applyElOutput)",
    leveling: "registry element via startMainVolumeLeveler; crossfade partner via primeVolumeLeveling",
    eq: "bindStyledOutput on both A and B (crossOrigin anonymous, local asset URLs), plus leveler tick",
  },
  {
    file: "src/components/player-view/PlayerMedia.tsx",
    volume: "applyMediaOutputState",
    leveling: "registry element (player-video) via startMainVolumeLeveler",
    eq: "video: ensureStyledOutput from the leveler tick (crossOrigin anonymous, local); replaces the capture tap",
  },
  {
    file: "src/components/mini-player/MiniMediaSurface.tsx",
    volume: "applyMediaOutputState",
    leveling: "useVolumeLeveler(mediaRef)",
    eq: "ensureStyledOutput from the leveler tick in the pop-out window (own graph, crossOrigin anonymous before src, settings via storage event, curve drags via the draft channel). The prefetch <audio> never plays and is exempt",
  },
  {
    file: "src/components/music-mini/MusicMiniPlayer.tsx",
    volume: "applyMediaOutputState via useMusicMiniPlayback",
    leveling: "useVolumeLeveler(playback.audioRef)",
    eq: "ensureStyledOutput from the leveler tick in its own window (crossOrigin anonymous before src)",
  },
  {
    file: "src/components/music/musicPreview.ts",
    volume: "own per-frame write: uiVolumeToGain * leveling * ramp * tail",
    leveling: "levelingGainNow for local files; streams have no profile",
    eq: "local previews: crossOrigin anonymous before src, ensureStyledOutput per frame, graph disposed on drop. YouTube Music stream previews are cross-origin without CORS and play unstyled",
  },
  {
    file: "src/scheduled/recap-finale/useSoundtrack.ts",
    volume: "own fade ramp through mediaOutputGain with the player volume and mute",
    leveling: "attachVolumeLeveler",
    eq: "local file, crossOrigin anonymous before src; styled through the leveler tick, graph disposed on release",
  },
  {
    file: "src/components/library/LibraryVideoCard.tsx",
    volume: "usePreviewOutput",
    leveling: "usePreviewOutput (attachVolumeLeveler)",
    eq: "local file, crossOrigin anonymous before src; styled through the leveler tick, freed by the detached-element sweep",
  },
  {
    file: "src/components/library/FeedVideoCard.tsx",
    volume: "usePreviewOutput",
    leveling: "no-op: remote streams have no loudness profile",
    eq: "not covered: googlevideo streams are cross-origin without CORS and would go silent through MediaElementSource",
    exempt: "remote stream, cannot be processed",
  },
  {
    file: "src/components/onboarding/ExpandedDemo.tsx",
    volume: "n/a",
    leveling: "n/a",
    eq: "n/a",
    exempt: "muted decorative clip",
  },
  {
    file: "src/components/onboarding/GuidePhaseClip.tsx",
    volume: "n/a",
    leveling: "n/a",
    eq: "n/a",
    exempt: "muted decorative clip",
  },
  {
    file: "src/components/whats-new/WhatsNewFeatures.tsx",
    volume: "n/a",
    leveling: "n/a",
    eq: "n/a",
    exempt: "muted decorative clip",
  },
  {
    file: "src/components/whats-new/WhatsNewPreview.tsx",
    volume: "n/a",
    leveling: "n/a",
    eq: "n/a",
    exempt: "muted decorative clip",
  },
  {
    file: "src/components/dev-captures/viewer/ViewerSlide.tsx",
    volume: "n/a",
    leveling: "n/a",
    eq: "n/a",
    exempt: "dev-only agent clip player, encoded with no audio track (record.mjs -an)",
  },
];

/**
 * Not elements of ours, so no source file to list: the Explorer, Music Explore and Games glance
 * webviews play remote page audio the app cannot reach. PlayerView's `!audioDelegated` audio
 * elements and its prefetch audio never render or never play in the main window.
 */
export const AUDIO_SURFACE_NOTES = [
  "Explorer, Music Explore and Games glance webviews: remote pages, exempt",
  "PlayerView audio-only and prefetch audio: dead branch in main (host A/B play instead), exempt",
] as const;
