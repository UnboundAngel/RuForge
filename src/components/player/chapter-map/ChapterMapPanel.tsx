import { useLayoutEffect, useRef, type ReactNode } from "react";
import { HoverMarqueeText } from "@/components/music/HoverMarqueeText";
import { MusicMenuPanel } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE } from "@/components/music/musicMenuTokens";
import type { NormalizedChapter } from "@/chapters";
import { cn } from "@/lib/utils";
import { ScrubberHoverThumb } from "@/scrubSpritePreview";
import { SECONDS_PER_THUMB } from "@/scrubSpriteGrid";
import { SkipBack, SkipForward, type IconType } from "@/components/icons/blade/icons";

export type ChapterMapProps = {
  chapters: NormalizedChapter[];
  activeIndex: number;
  onSeek: (timeSec: number) => void;
  onPrev: () => void;
  onNext: () => void;
  /** Scrub sprite sheets the seek bar already loaded; empty means rows go without thumbnails. */
  spritePaths: string[];
  duration: number;
  formatTime: (sec: number) => string;
};

const THUMB_W = 64;

/** A frame a little into the chapter: the very first one is often black from the cut. */
function thumbTime(c: NormalizedChapter): number {
  return c.start_time + Math.min(SECONDS_PER_THUMB, (c.end_time - c.start_time) / 2);
}

function StepButton({ label, icon: Glyph, disabled, onClick }: { label: string; icon: IconType; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      data-tooltip={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#cfcfcf] transition-colors duration-100 hover:bg-white/[0.07] hover:text-white disabled:pointer-events-none disabled:opacity-30"
    >
      <Glyph size={MUSIC_MENU_ICON_SIZE + 2} />
    </button>
  );
}

function ChapterRow({
  chapter,
  active,
  thumb,
  time,
  onPick,
}: {
  chapter: NormalizedChapter;
  active: boolean;
  thumb: ReactNode;
  time: string;
  onPick: () => void;
}) {
  return (
    <button
      type="button"
      data-chapter-active={active || undefined}
      aria-current={active || undefined}
      onClick={onPick}
      className={cn(
        "flex w-full shrink-0 items-center gap-2.5 rounded-md px-1.5 text-left text-[12px] transition-colors duration-100",
        thumb ? "py-1" : "h-7",
        active ? "bg-white/[0.09] text-white" : "text-[#cfcfcf] hover:bg-white/[0.07] hover:text-white",
      )}
    >
      {thumb}
      <span className="min-w-0 flex-1">
        <HoverMarqueeText text={chapter.title} slow className={active ? "font-semibold" : "font-medium"} />
      </span>
      <span className={cn("shrink-0 text-[11px] tabular-nums", active ? "text-[color:var(--rf-menu-accent)]" : "text-white/45")}>
        {time}
      </span>
    </button>
  );
}

/** Every chapter with its start time, the playing one highlighted and scrolled to the middle on open. */
export function ChapterMapPanel({ chapters, activeIndex, onSeek, onPrev, onNext, spritePaths, duration, formatTime }: ChapterMapProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const hasThumbs = spritePaths.length > 0 && duration > 0;

  // Only on open: later chapter changes must not yank the list out from under the pointer.
  useLayoutEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>("[data-chapter-active]");
    if (!list || !row) return;
    list.scrollTop = row.offsetTop - (list.clientHeight - row.offsetHeight) / 2;
  }, []);

  return (
    <MusicMenuPanel
      theme="library"
      role="dialog"
      aria-label="Chapters"
      className="max-h-[min(26rem,calc(100vh-8rem))] overflow-y-hidden"
    >
      <div className="flex shrink-0 items-center gap-0.5 pb-1 pl-2">
        <span className="min-w-0 flex-1 truncate text-[11px] tabular-nums text-white/45">
          Chapter {activeIndex + 1} of {chapters.length}
        </span>
        <StepButton label="Previous chapter" icon={SkipBack} onClick={onPrev} />
        <StepButton label="Next chapter" icon={SkipForward} disabled={activeIndex >= chapters.length - 1} onClick={onNext} />
      </div>
      <div ref={listRef} className="rf-scrollbar relative flex min-h-0 flex-1 flex-col overflow-y-auto">
        {chapters.map((c, i) => (
          <ChapterRow
            key={`${c.start_time}-${i}`}
            chapter={c}
            active={i === activeIndex}
            time={formatTime(c.start_time)}
            onPick={() => onSeek(c.start_time)}
            thumb={
              hasThumbs ? (
                <span className="shrink-0 overflow-hidden rounded-[5px]">
                  <ScrubberHoverThumb hoverTimeSec={thumbTime(c)} duration={duration} spritePaths={spritePaths} displayWidth={THUMB_W} className="!rounded-none" />
                </span>
              ) : null
            }
          />
        ))}
      </div>
    </MusicMenuPanel>
  );
}
