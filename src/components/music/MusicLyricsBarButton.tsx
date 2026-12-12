import { cn } from "@/lib/utils";
import { MusicLyricsMicIcon } from "@/components/icons/MusicLyricsMicIcon";

function lyricsLabels(open: boolean, available: boolean) {
  if (open) return { aria: "Hide lyrics", tip: "Hide lyrics", color: "var(--music-accent)" };
  if (available) return { aria: "Show lyrics", tip: "Lyrics", color: "var(--music-text-primary)" };
  return { aria: "No lyrics for this track", tip: "No lyrics", color: "var(--music-text-muted)" };
}

/** The player bar's lyrics toggle; dims when the track has none. */
export function MusicLyricsBarButton({
  open,
  available,
  onToggle,
  className,
}: {
  open: boolean;
  available: boolean;
  onToggle: () => void;
  className: string;
}) {
  const l = lyricsLabels(open, available);
  return (
    <button
      type="button"
      onClick={onToggle}
      className={cn(className, "rf-music-tooltip-anchor", open && "[&>*]:opacity-100")}
      style={{ color: l.color }}
      aria-label={l.aria}
      aria-pressed={open}
      data-tooltip={l.tip}
    >
      <MusicLyricsMicIcon available={available} size={18} />
    </button>
  );
}
