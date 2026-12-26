import { invoke } from "@tauri-apps/api/core";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { primaryArtist, rawArtistFromFile } from "@/components/music/musicArtist";
import { bestCoverPath, isAudioOnlyPath } from "@/mediaKind";
import type { MediaFile } from "@/types";

/*
 * Chromium's media keys are off in app webviews (on Windows only) so Windows names the
 * session RuForge instead of WebView2; the Rust side owns it and this reports what plays here.
 */

export type NativeNowPlaying = {
  title: string;
  artist: string;
  coverPath: string | null;
  playing: boolean;
  /** Muted or at zero volume: the session still shows it, but it takes no turn as audible. */
  muted: boolean;
  position: number;
  duration: number;
  canPrev: boolean;
  canNext: boolean;
};

export type NativeMediaAction =
  | { type: "play" }
  | { type: "pause" }
  | { type: "stop" }
  | { type: "prev" }
  | { type: "next" }
  | { type: "seek"; seconds: number };

const MEDIA_CONTROL_EVENT = "ruforge:media-control";
/** Windows runs the flyout clock itself; only a real jump needs a resend. */
const POSITION_DRIFT_S = 1.5;

export function nowPlayingMeta(file: MediaFile): Pick<NativeNowPlaying, "title" | "artist" | "coverPath"> {
  return {
    title: file.name || "RuForge",
    artist: isAudioOnlyPath(file.path) ? primaryArtist(rawArtistFromFile(file)) || "" : "",
    coverPath: bestCoverPath(file) ?? file.thumbnailPath ?? file.ruforgePosterPath ?? null,
  };
}

export type NativeMediaSync = {
  push: (state: NativeNowPlaying | null) => void;
  dispose: () => void;
};

/** One window's report to the Windows media session, deduped so per-frame callers stay cheap. */
export function createNativeMediaSync(
  onAction: (action: NativeMediaAction) => void,
): NativeMediaSync {
  let sentKey: string | null = null;
  let sentPosition = 0;
  let sentAt = 0;
  let sentPlaying = false;

  const send = (state: NativeNowPlaying | null) => {
    void invoke("media_controls_sync", { state }).catch(() => {
      sentKey = null;
    });
  };

  const push = (state: NativeNowPlaying | null) => {
    if (!state) {
      if (sentKey === null) return;
      sentKey = null;
      send(null);
      return;
    }
    const { position, ...rest } = state;
    const key = JSON.stringify(rest);
    const now = performance.now();
    const expected = sentPosition + (sentPlaying ? (now - sentAt) / 1000 : 0);
    if (key === sentKey && Math.abs(position - expected) < POSITION_DRIFT_S) return;
    sentKey = key;
    sentPosition = position;
    sentAt = now;
    sentPlaying = state.playing;
    send(state);
  };

  const unlisten = getCurrentWebviewWindow().listen<NativeMediaAction>(
    MEDIA_CONTROL_EVENT,
    (event) => onAction(event.payload),
  );

  return {
    push,
    dispose: () => {
      push(null);
      void unlisten.then((off) => off());
    },
  };
}
