import { useState } from "react";
import {
  AudioLines,
  BadgeDollarSign,
  Coffee,
  Eye,
  LogIn,
  LogOut,
  Megaphone,
  MicVocal,
  MousePointerClick,
  Play,
  Star,
  Scissors,
  type LucideIcon,
} from "lucide-react";

import { formatDuration } from "@/components/downloader/downloaderFormat";
import { HoverMarqueeText } from "../../HoverMarqueeText";

type RowState = { active: boolean; played: number; onSeek: () => void };

/** Shared shell: the playing row fills left to right as its part plays. */
function SegmentRowShell({
  active,
  played,
  onSeek,
  lead,
  title,
  subline,
  rest,
}: RowState & { lead: React.ReactNode; title: string; subline: string; rest: string }) {
  const [hovered, setHovered] = useState(false);
  return (
    <button
      type="button"
      className="rf-seg-row"
      data-active={active ? "true" : "false"}
      data-past={!active && played >= 1 ? "true" : undefined}
      onClick={onSeek}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {active && <span className="rf-seg-row-fill" style={{ transform: `scaleX(${played})` }} aria-hidden />}
      {lead}
      <span className="relative min-w-0 flex-1">
        <HoverMarqueeText text={title} active={hovered} className="rf-seg-row-title text-[13px] font-semibold" />
        <span className="block truncate text-[11.5px] rf-panel-label">{subline}</span>
      </span>
      <span className="relative shrink-0 text-[11.5px] tabular-nums rf-panel-label">{rest}</span>
    </button>
  );
}

export function ChapterRow({
  index,
  title,
  artist,
  start,
  end,
  ...state
}: RowState & { index: number; title: string; artist: string | null; start: number; end: number }) {
  return (
    <SegmentRowShell
      {...state}
      lead={
        <span className="rf-seg-row-lead" aria-hidden>
          <span data-lead="rest">{state.active ? <AudioLines size={15} /> : index + 1}</span>
          <span data-lead="hover">
            <Play size={13} fill="currentColor" strokeWidth={0} />
          </span>
        </span>
      }
      title={title}
      subline={artist ? `${artist} · ${formatDuration(start)}` : formatDuration(start)}
      rest={formatDuration(Math.max(0, end - start))}
    />
  );
}

const SKIP_KINDS: Record<string, { label: string; icon: LucideIcon }> = {
  sponsor: { label: "Sponsor", icon: BadgeDollarSign },
  selfpromo: { label: "Self-promo", icon: Megaphone },
  interaction: { label: "Like and subscribe", icon: MousePointerClick },
  intro: { label: "Intro", icon: LogIn },
  outro: { label: "Outro", icon: LogOut },
  preview: { label: "Preview", icon: Eye },
  filler: { label: "Filler", icon: Coffee },
  music_offtopic: { label: "Talking, no music", icon: MicVocal },
  poi_highlight: { label: "Highlight", icon: Star },
};

export function SkipRow({
  category,
  description,
  color,
  start,
  end,
  ...state
}: RowState & { category: string; description: string | undefined; color: string; start: number; end: number }) {
  const kind = SKIP_KINDS[category];
  const Icon = kind?.icon ?? Scissors;
  const label = kind?.label ?? category;
  const named = description?.trim();
  return (
    <SegmentRowShell
      {...state}
      lead={
        <span className="rf-seg-row-icon" style={{ "--rf-seg-kind": color } as React.CSSProperties} aria-hidden>
          <Icon size={15} />
        </span>
      }
      title={named || label}
      subline={`${named ? `${label} · ` : ""}${formatDuration(start)} to ${formatDuration(end)}`}
      rest={formatDuration(Math.max(0, end - start))}
    />
  );
}
