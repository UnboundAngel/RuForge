import { describe, expect, it } from "vitest";

import { buildPresence, createPresenceSessions, type PresenceInput } from "../../src/lib/discordPresenceSnapshot";
import type { MainPlaybackSnapshot } from "@/context/MainPlaybackContext";
import { DEFAULT_SETTINGS } from "@/store/types";
import type { MediaFile } from "@/types";

const VIDEO_ID = "dQw4w9WgXcQ";
const NOW = 1_800_000_000_000;

function file(over: Partial<MediaFile> = {}): MediaFile {
  return {
    name: "Song.mp3",
    path: "C:/music/Song.mp3",
    duration: 200,
    sourceId: VIDEO_ID,
    sourceUrl: null,
    canonicalTitle: "Real Song",
    canonicalArtist: "The Band",
    ...over,
  } as MediaFile;
}

function input(over: Partial<PresenceInput> = {}, settings: Partial<PresenceInput["settings"]> = {}) {
  return {
    settings: { ...DEFAULT_SETTINGS, discordPresenceEnabled: true, ...settings },
    playingFile: null,
    activityOwner: "main",
    activityHandoff: null,
    activeTab: "media",
    navMode: "videos",
    downloadJobs: [],
    settingsOpen: false,
    downloaderOpen: false,
    ...over,
  } as PresenceInput;
}

const playing = (currentTime = 10): MainPlaybackSnapshot => ({ paused: false, currentTime, duration: 200 });
const paused: MainPlaybackSnapshot = { paused: true, currentTime: 10, duration: 200 };

describe("buildPresence", () => {
  it("sends nothing when presence is off", () => {
    const st = input({ playingFile: file() }, { discordPresenceEnabled: false });
    expect(buildPresence(st, playing(), createPresenceSessions(), NOW)).toBeNull();
  });

  it("shows music as Listening with the artist in the member list", () => {
    const st = input({ playingFile: file() }, { discordPresenceShowCovers: false });
    const p = buildPresence(st, playing(), createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({
      kind: "listening",
      details: "Real Song",
      state: "The Band",
      statusLine: "state",
      youtubeId: VIDEO_ID,
      startTimestamp: NOW / 1000 - 10,
      endTimestamp: NOW / 1000 - 10 + 200,
    });
  });

  it("keeps the artist and tags paused music", () => {
    const st = input({ playingFile: file() }, { discordPresenceShowCovers: false });
    const p = buildPresence(st, paused, createPresenceSessions(), NOW)!;
    expect(p.state).toBe("The Band - Paused");
    expect(p.startTimestamp).toBeNull();
    expect(p.endTimestamp).toBeNull();
  });

  it("hides the title, artist, link and cover when titles are off", () => {
    const st = input({ playingFile: file() }, { discordPresenceShowTitles: false });
    const p = buildPresence(st, paused, createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({
      details: "Listening to music",
      state: "Paused",
      statusLine: "name",
      youtubeId: null,
      
    });
  });

  it("shows video as Watching with the title in the member list", () => {
    const video = file({ path: "C:/videos/Clip.mp4", name: "Clip.mp4", canonicalTitle: "Clip" });
    const st = input({ playingFile: video }, { discordPresenceShowCovers: false });
    const p = buildPresence(st, paused, createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({ kind: "watching", details: "Clip", state: "Paused", statusLine: "details" });
  });

  it("keeps the timer anchor through small drift and a 0:00 glitch", () => {
    const sessions = createPresenceSessions();
    const st = input({ playingFile: file() }, { discordPresenceShowCovers: false });
    const first = buildPresence(st, playing(10), sessions, NOW)!;
    const drift = buildPresence(st, playing(16.5), sessions, NOW + 5000)!;
    const glitch = buildPresence(st, playing(0), sessions, NOW + 6000)!;
    expect(drift.startTimestamp).toBe(first.startTimestamp);
    expect(glitch.startTimestamp).toBe(first.startTimestamp);
  });

  it("advances a mini player's position from when it last synced", () => {
    const st = input(
      {
        activityOwner: "music-mini",
        activityHandoff: { file: file(), startTime: 30, paused: false, syncedAt: NOW - 20_000 },
      },
      { discordPresenceShowCovers: false },
    );
    const p = buildPresence(st, null, createPresenceSessions(), NOW)!;
    expect(p.startTimestamp).toBe(NOW / 1000 - 50);
  });

  it("counts every active download", () => {
    const jobs = [
      { id: "a", status: "downloading", title: "First video" },
      { id: "b", status: "downloading", title: "Second video" },
      { id: "c", status: "queued", title: "Third video" },
    ] as PresenceInput["downloadJobs"];
    const withTitles = buildPresence(input({ downloadJobs: jobs }), null, createPresenceSessions(), NOW)!;
    expect(withTitles.details).toBe("Downloading First video and 1 more");
    const st = input({ downloadJobs: jobs }, { discordPresenceShowTitles: false });
    expect(buildPresence(st, null, createPresenceSessions(), NOW)!.details).toBe("Downloading 2 files");
  });

  it("says Exploring YouTube without naming what is open", () => {
    const p = buildPresence(input({ activeTab: "explorer" }), null, createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({ details: "Exploring YouTube", statusLine: "name", youtubeId: null });
  });

  it("stays quiet while browsing when browsing status is off", () => {
    const st = input({ activeTab: "explorer" }, { discordPresenceShowBrowsing: false });
    expect(buildPresence(st, null, createPresenceSessions(), NOW)).toBeNull();
  });
});

describe("cover request", () => {
  it("asks for the album cover by release id for music", () => {
    const st = input({ playingFile: file({ mbReleaseId: " AAA " }) });
    const p = buildPresence(st, playing(), createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({ showCover: true, mbReleaseId: "AAA", youtubeId: VIDEO_ID });
  });

  it("asks for the thumbnail only on videos and never sends a release id", () => {
    const video = file({ path: "C:/v/Clip.mp4", mbReleaseId: "AAA" });
    const p = buildPresence(input({ playingFile: video }), paused, createPresenceSessions(), NOW)!;
    expect(p).toMatchObject({ showCover: true, mbReleaseId: null });
  });

  it("asks for no cover when covers or titles are off", () => {
    const song = file({ mbReleaseId: "AAA" });
    const noCovers = input({ playingFile: song }, { discordPresenceShowCovers: false });
    expect(buildPresence(noCovers, playing(), createPresenceSessions(), NOW)).toMatchObject({
      showCover: false,
      mbReleaseId: null,
      largeText: null,
    });
    const noTitles = input({ playingFile: song }, { discordPresenceShowTitles: false });
    expect(buildPresence(noTitles, playing(), createPresenceSessions(), NOW)).toMatchObject({
      showCover: false,
      mbReleaseId: null,
    });
  });
});
