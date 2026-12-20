import type { RefObject, VideoHTMLAttributes } from "react";
import type { CompanionItem, MediaMode, SponsorSegment } from "../../types";

export type PlayerSheetProps = {
  open: boolean;
  item: CompanionItem | null;
  kind: MediaMode;
  context: string;
  /** 1 when the track moved forward, -1 for previous; sets the art slide direction. */
  direction: number;
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Mini player card the sheet grows out of and collapses into. */
  originRef: RefObject<HTMLDivElement | null>;
  videoProps: VideoHTMLAttributes<HTMLVideoElement>;
  paused: boolean;
  /** The track is being fetched from the PC or stalled waiting for data. */
  buffering: boolean;
  duration: number;
  loop: boolean;
  shuffle: boolean;
  speed: number;
  speeds: readonly number[];
  sbEnabled: boolean;
  sbSegments: SponsorSegment[];
  spriteCount: number;
  activeSbSegment: SponsorSegment | null;
  hasPrev: boolean;
  hasNext: boolean;
  upNext: CompanionItem[];
  error: string | null;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (t: number) => void;
  onLoop: (on: boolean) => void;
  onShuffle: (on: boolean) => void;
  onSpeed: (s: number) => void;
  onSbEnabled: (on: boolean) => void;
  onSkipSegment: () => void;
  onOpenQueue: () => void;
  onPlayQueued: (item: CompanionItem) => void;
};
