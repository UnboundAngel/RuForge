import { formatDuration } from "@/components/downloader/downloaderFormat";
import { useOptionalMainAudioCurrentTime, useOptionalMainAudioPlayback } from "@/playback/mainAudioPlaybackContext";

/**
 * The line between Now playing and Next up is the song itself: elapsed time burns along it in
 * red, trailing off behind the playhead, with the time on either end. Its own component so the
 * playhead ticks re-render only this.
 */
export function NowPlayingRule({ fallbackDuration }: { fallbackDuration: number }) {
  const time = useOptionalMainAudioCurrentTime() ?? 0;
  const liveDuration = useOptionalMainAudioPlayback()?.duration ?? 0;
  const duration = liveDuration > 0 ? liveDuration : fallbackDuration;
  const progress = duration > 0 ? Math.min(1, Math.max(0, time / duration)) : 0;

  return (
    <div className="rf-np-rule flex items-center gap-2.5 px-4 pt-2" aria-hidden>
      <span className="rf-np-rule-time">{formatDuration(time)}</span>
      <span className="rf-np-rule-track relative h-[2px] flex-1 rounded-full">
        <span className="rf-np-rule-fill absolute inset-0 rounded-full" style={{ transform: `scaleX(${progress})` }} />
      </span>
      <span className="rf-np-rule-time">{duration > 0 ? `-${formatDuration(Math.max(0, duration - time))}` : ""}</span>
    </div>
  );
}
