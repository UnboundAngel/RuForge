import type { TranscriptVariant } from "@/copyTranscript";
import type { SubtitleTrack } from "@/localVideoSubtitles";
import type { MediaFile } from "@/types";
import type { PlayerMenuActions } from "./playerMenuPages";

type Toggle = PlayerMenuActions["upNext"];

/** The player's raw state; `playerMenuActions` decides which parts this file can offer. */
type PlayerMenuInput = {
  file: MediaFile;
  audioOnly: boolean;
  subtitleTracks: SubtitleTrack[];
  subtitleLang: string | null;
  onPickSubtitle: (lang: string | null) => void;
  upNext: Toggle;
  comments: Toggle;
  /** The playlist or Next up order playback follows, same as the next and previous video keys. */
  order: readonly MediaFile[];
  onPlayFile: (file: MediaFile) => void;
  onCopyTranscript: (variant: TranscriptVariant) => void;
  sponsorBlockOn: boolean;
  onRefreshSponsorBlock: () => void;
};

export function playerMenuActions(i: PlayerMenuInput): PlayerMenuActions {
  const hasSubtitles = i.subtitleTracks.length > 0;
  return {
    file: i.file,
    subtitles:
      hasSubtitles && !i.audioOnly
        ? { tracks: i.subtitleTracks, enabledLang: i.subtitleLang, onPick: i.onPickSubtitle }
        : null,
    upNext: i.upNext,
    comments: i.audioOnly ? null : i.comments,
    sequence: { order: i.order, audio: i.audioOnly, play: i.onPlayFile },
    onCopyTranscript: hasSubtitles ? i.onCopyTranscript : null,
    onRefreshSponsorBlock: i.file.sourceId && i.sponsorBlockOn ? i.onRefreshSponsorBlock : null,
  };
}
