import type { Dispatch, MutableRefObject, RefObject, SetStateAction } from "react";
import type { MediaFile } from "../../types";
import type { MainAudioPlaybackValue } from "@/playback/mainAudioPlaybackContext";
import type { PlayerCenterFeedbackState } from "../player/PlayerCenterFeedback";

export type ShowCenterFeedback = (next: PlayerCenterFeedbackState) => void;

/** Playback state and refs every player hook reads; built once per render by `usePlayerCore`. */
export interface PlayerCore {
  file: MediaFile;
  audioOnly: boolean;
  audioDelegated: boolean;
  hostAudio: MainAudioPlaybackValue | null;
  hostTime: number;
  bridgeActive: boolean;
  mediaRef: RefObject<HTMLMediaElement | null>;
  durationRef: MutableRefObject<number>;
  togglePlayRef: MutableRefObject<() => void>;
  seekToTimeRef: MutableRefObject<(t: number) => void>;
  beginScrubRef: MutableRefObject<() => void>;
  releaseScrubRef: MutableRefObject<(seconds: number) => void>;
  progress: number;
  duration: number;
  currentTime: number;
  buffered: number;
  isPaused: boolean;
  setProgress: Dispatch<SetStateAction<number>>;
  setDuration: Dispatch<SetStateAction<number>>;
  setCurrentTime: Dispatch<SetStateAction<number>>;
  setBuffered: Dispatch<SetStateAction<number>>;
  setIsPaused: Dispatch<SetStateAction<boolean>>;
  syncPausedFromMedia: (paused: boolean) => void;
  syncVideoBridgeTelemetry: () => void;
  registerVideoMediaIfActive: (el: HTMLMediaElement | null) => void;
  bindVideoRef: (node: HTMLVideoElement | null) => void;
}
