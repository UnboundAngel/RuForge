import { useMemo } from "react";
import { ListMusic } from "@/components/icons/blade/icons";

import type { SponsorBlockSegment } from "@/sponsorBlock";
import type { Chapter } from "@/types";
import { sbSegmentColor } from "@/sponsorBlockColors";
import { formatDuration } from "@/components/downloader/downloaderFormat";
import { useMainAudioCurrentTime } from "@/playback/mainAudioPlaybackContext";
import { Switch } from "@/components/ui/Switch";
import { HoverMarqueeText } from "./HoverMarqueeText";
import { PanelSectionLabel } from "./right-panel/PanelSectionLabel";
import { partProgress, splitChapterTitle } from "./right-panel/segments/chapterTitle";
import { SongMap, type MapPart } from "./right-panel/segments/SongMap";
import { ChapterRow, SkipRow } from "./right-panel/segments/SegmentRows";
import "./right-panel/segments/segments.css";

type Props = {
  duration: number;
  chapters: Chapter[] | null;
  sbSegments: SponsorBlockSegment[];
  musicOnlySkip: boolean;
  onToggleMusicOnlySkip: () => void;
  onSeek: (t: number) => void;
};

type ChapterPart = MapPart & { title: string; artist: string | null };

export function MusicSegmentsTab({ duration, chapters, sbSegments, musicOnlySkip, onToggleMusicOnlySkip, onSeek }: Props) {
  const time = useMainAudioCurrentTime();

  const skips = useMemo(() => sbSegments.filter((s) => s.actionType === "skip"), [sbSegments]);
  const parts = useMemo(() => chapterParts(chapters, duration), [chapters, duration]);
  const activeIdx = parts.findIndex((p) => time >= p.start && time < p.end);
  const active = activeIdx >= 0 ? parts[activeIdx] : undefined;
  const mapParts: MapPart[] =
    parts.length > 0 ? parts : [{ key: "whole", start: 0, end: duration, label: "Whole song" }];

  return (
    <div className="flex flex-col h-full overflow-y-auto rf-scrollbar select-none">
      <div className="shrink-0 px-4 pt-3 pb-2">
        {active ? (
          <div className="mb-3 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider rf-panel-label">
              Part {activeIdx + 1} of {parts.length}
            </p>
            <HoverMarqueeText text={active.title} className="mt-0.5 text-[17px] font-bold text-white" />
            <p className="truncate text-[12px] rf-panel-label">
              {active.artist ? `${active.artist} · ` : ""}
              {formatDuration(Math.max(0, active.end - time))} left in this part
            </p>
          </div>
        ) : null}
        {duration > 0 && (parts.length > 0 || skips.length > 0) && (
          <SongMap parts={mapParts} skips={skips} duration={duration} time={time} onSeek={onSeek} />
        )}
      </div>

      <label className="shrink-0 mx-1 flex h-11 items-center justify-between gap-3 rounded-lg px-3 cursor-pointer hover:bg-white/[0.04] transition-colors duration-200">
        <span className="text-[13px] text-white/85">Skip parts with no music</span>
        <Switch size="sm" checked={musicOnlySkip} onChange={onToggleMusicOnlySkip} label="Skip parts with no music" />
      </label>

      {parts.length > 0 && (
        <section className="pb-2">
          <PanelSectionLabel>Chapters</PanelSectionLabel>
          {parts.map((p, i) => (
            <ChapterRow
              key={p.key}
              index={i}
              title={p.title}
              artist={p.artist}
              start={p.start}
              end={p.end}
              active={i === activeIdx}
              played={partProgress(time, p.start, p.end)}
              onSeek={() => onSeek(p.start)}
            />
          ))}
        </section>
      )}

      {skips.length > 0 && (
        <section className="pb-3">
          <PanelSectionLabel>SponsorBlock</PanelSectionLabel>
          {skips.map((seg) => {
            const [start, end] = seg.segment;
            return (
              <SkipRow
                key={seg.UUID}
                category={seg.category}
                description={seg.description}
                color={sbSegmentColor(seg.category, seg.actionType) ?? "#a8a8a8"}
                start={start}
                end={end}
                active={time >= start && time < end}
                played={partProgress(time, start, end)}
                onSeek={() => onSeek(start)}
              />
            );
          })}
        </section>
      )}

      {parts.length === 0 && skips.length === 0 && (
        <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/[0.05] text-white/60">
            <ListMusic size={22} />
          </span>
          <p className="text-[13px] rf-panel-label">no chapters on this one.. it just plays straight through</p>
        </div>
      )}
    </div>
  );
}

function chapterParts(chapters: Chapter[] | null, duration: number): ChapterPart[] {
  if (!chapters || chapters.length < 2) return [];
  return chapters.map((ch, i) => {
    const next = chapters[i + 1]?.start_time;
    const end = next ?? (duration > 0 ? duration : ch.end_time);
    const named = ch.title?.trim() ? splitChapterTitle(ch.title) : { title: `Chapter ${i + 1}`, artist: null };
    return { key: ch.start_time, start: ch.start_time, end, label: named.title, ...named };
  });
}
