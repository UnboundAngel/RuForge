import { beforeEach, describe, expect, it, vi } from "vitest";

const { invoke, run } = vi.hoisted(() => ({ invoke: vi.fn(), run: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@/lib/musicExploreAutoSave", () => ({ runMusicExploreAutoSave: run }));
vi.mock("@/lib/musicExploreAutoSaveQueue", () => ({ musicExploreAutoSaveQueue: vi.fn() }));
vi.mock("@/explorerWebviewLifecycle", () => ({ explorerSurfaceLabel: () => "explorer-view" }));
vi.mock("@/components/navigation/explorerDownload", () => ({
  readLiveExplorerUrl: () => Promise.resolve("https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PL1"),
}));
const settings = { autoDownloadWatchedVideos: true };
vi.mock("@/store/ruforgeStore", () => ({ useRuforgeStore: { getState: () => ({ settings }) } }));

import { EXPLORER_WATCHED_VIDEO_INSTALL } from "@/explorerProfileScript/watchedVideoInstall";
import { saveWatchedVideo } from "./useRemotePageScripts";

describe("saveWatchedVideo", () => {
  beforeEach(() => {
    run.mockClear();
    settings.autoDownloadWatchedVideos = true;
  });

  it("queues only the video the Explorer is on, with the setting on", async () => {
    await saveWatchedVideo("aaaaaaaaaaa", "A");
    expect(run).toHaveBeenCalledTimes(1);
    await saveWatchedVideo("bbbbbbbbbbb", "spoofed");
    settings.autoDownloadWatchedVideos = false;
    await saveWatchedVideo("aaaaaaaaaaa", "A");
    expect(run).toHaveBeenCalledTimes(1);
  });
});

describe("watched video page script", () => {
  it("emits once after 15 seconds of real playback", () => {
    const emitted: unknown[] = [];
    const video = { paused: false };
    let ad = false;
    const player = {
      getVideoData: () => ({ video_id: "aaaaaaaaaaa", title: "A" }),
      classList: { contains: (c: string) => ad && c === "ad-showing" },
      querySelector: () => video,
    };
    let tick = () => {};
    const window = {
      __TAURI_INTERNALS__: {
        invoke: (_: string, args: { payload: unknown }) => {
          emitted.push(args.payload);
          return Promise.resolve();
        },
      },
    };
    const location = { hostname: "www.youtube.com", pathname: "/watch" };
    new Function("window", "document", "location", "setInterval", EXPLORER_WATCHED_VIDEO_INSTALL)(
      window,
      { getElementById: () => player },
      location,
      (fn: () => void) => (tick = fn),
    );
    const seconds = (n: number) => {
      for (let i = 0; i < n; i += 1) tick();
    };
    seconds(10);
    video.paused = true;
    seconds(30);
    video.paused = false;
    ad = true;
    seconds(30);
    ad = false;
    seconds(4);
    expect(emitted).toEqual([]);
    seconds(20);
    expect(emitted).toEqual([{ videoId: "aaaaaaaaaaa", title: "A" }]);
  });
});
