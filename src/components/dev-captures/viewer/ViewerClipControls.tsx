import { useEffect, useState } from "react";
import { Pause, Play, Volume2, VolumeX } from "lucide-react";
import { formatTime } from "@/components/player-view/formatTime";
import { Slider } from "@/components/ui/Slider";
import { StateToggleButton } from "@/components/ui/StateToggleButton";

const EVENTS = ["play", "pause", "timeupdate", "durationchange", "volumechange", "loadedmetadata"] as const;

/** Play/pause, scrubber, time and mute inside a clip slide's bottom edge; shown on hover and while paused. */
export function ViewerClipControls({ video }: { video: HTMLVideoElement | null }) {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!video) return;
    const onChange = () => bump((n) => n + 1);
    for (const ev of EVENTS) video.addEventListener(ev, onChange);
    return () => {
      for (const ev of EVENTS) video.removeEventListener(ev, onChange);
    };
  }, [video]);
  if (!video) return null;

  const duration = Number.isFinite(video.duration) ? video.duration : 0;
  const paused = video.paused;
  return (
    <div
      className="rf-capture-viewer-pill rf-capture-viewer-clipbar absolute inset-x-3 bottom-3 flex h-10 items-center gap-2 px-1"
      data-paused={paused || undefined}
      onPointerDown={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <StateToggleButton label={paused ? "Play" : "Pause"} size="sm" className="rf-capture-viewer-chevron" onClick={() => void (paused ? video.play() : video.pause())}>
        {paused ? <Play size={16} strokeWidth={2} fill="currentColor" /> : <Pause size={16} strokeWidth={2} fill="currentColor" />}
      </StateToggleButton>
      <Slider
        level={duration ? video.currentTime / duration : 0}
        onChange={(l) => {
          video.currentTime = l * duration;
        }}
        label="Seek"
        valueText={formatTime(video.currentTime)}
        thumbFill="rgb(24 24 24)"
        className="min-w-0 flex-1"
      />
      <span className="shrink-0 text-[12px] tabular-nums text-stone-300">
        {formatTime(video.currentTime)} / {formatTime(duration)}
      </span>
      <StateToggleButton label={video.muted ? "Unmute" : "Mute"} size="sm" className="rf-capture-viewer-chevron" onClick={() => {
          video.muted = !video.muted;
        }}>
        {video.muted ? <VolumeX size={16} strokeWidth={2} /> : <Volume2 size={16} strokeWidth={2} />}
      </StateToggleButton>
    </div>
  );
}
