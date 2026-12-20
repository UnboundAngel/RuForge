import type { ReactNode } from "react";
import { Icon } from "@iconify/react";
import {
  Check,
  Ellipsis,
  Layers,
  MessageSquare,
  RefreshCw,
  SkipBack,
  SkipForward,
  SlidersVertical,
  type LucideIcon,
} from "lucide-react";
import { MusicMenuRow, MusicMenuSection, MusicMenuSubmenuRow } from "@/components/music/musicMenuUi";
import { MUSIC_MENU_ICON_SIZE, MUSIC_MENU_TONES } from "@/components/music/musicMenuTokens";
import { transcriptRowsFor } from "@/components/library/transcriptRows";
import type { TranscriptVariant } from "@/copyTranscript";
import type { SubtitleTrack } from "@/localVideoSubtitles";
import type { MediaFile } from "@/types";
import { PlayerMenuPageHeader } from "./PlayerMenuPageHeader";
import { useVideoSteps, type VideoSequence } from "./useVideoSteps";

const TONE = MUSIC_MENU_TONES.player;
const lucide = (C: LucideIcon) => <C size={MUSIC_MENU_ICON_SIZE} strokeWidth={2.25} />;
const iconify = (name: string) => <Icon icon={name} width={MUSIC_MENU_ICON_SIZE} />;

export type PlayerMenuPage = "main" | "subtitles" | "equalizer" | "genres" | "more" | "transcript";

type Toggle = { active: boolean; onToggle: () => void };

/** What the player hands the menu; a null part has nothing to offer for this file. */
export type PlayerMenuActions = {
  file: MediaFile;
  subtitles: { tracks: SubtitleTrack[]; enabledLang: string | null; onPick: (lang: string | null) => void } | null;
  upNext: Toggle;
  comments: Toggle | null;
  sequence: VideoSequence;
  onCopyTranscript: ((variant: TranscriptVariant) => void) | null;
  onRefreshSponsorBlock: (() => void) | null;
};

export type PageProps = {
  a: PlayerMenuActions;
  go: (page: PlayerMenuPage) => void;
  back: () => void;
  close: () => void;
};

const valueText = (text: string) => <span className="shrink-0 text-[11px] text-white/45">{text}</span>;

function checkMark(on: boolean): ReactNode {
  return on ? <Check size={12} strokeWidth={2.5} className="shrink-0 text-[color:var(--rf-menu-accent)]" /> : null;
}

/** Runs `fn` and closes, for rows whose result shows on the video rather than in the menu. */
const andClose = (close: () => void, fn: () => void) => () => {
  close();
  fn();
};

function hasMorePage(a: PlayerMenuActions): boolean {
  return !!(a.comments || a.onCopyTranscript || a.onRefreshSponsorBlock);
}

function SequenceRows({ a, close }: PageProps) {
  const { prev, next } = useVideoSteps(a.file, a.sequence);
  const noun = a.sequence.audio ? "track" : "video";
  return (
    <MusicMenuSection label={noun === "track" ? "Tracks" : "Videos"}>
      <MusicMenuRow
        tone={TONE}
        icon={lucide(SkipBack)}
        label={`Previous ${noun}`}
        disabled={!prev}
        onClick={prev ? andClose(close, prev) : undefined}
      />
      <MusicMenuRow
        tone={TONE}
        icon={lucide(SkipForward)}
        label={`Next ${noun}`}
        disabled={!next}
        onClick={next ? andClose(close, next) : undefined}
      />
    </MusicMenuSection>
  );
}

function SubtitlesRow({ a, go, close }: PageProps) {
  const s = a.subtitles;
  if (!s) return null;
  const icon = iconify("streamline-ultimate:subtitles");
  if (s.tracks.length === 1) {
    const on = s.enabledLang != null;
    return (
      <MusicMenuRow
        tone={TONE}
        icon={icon}
        label="Subtitles"
        active={on}
        trailing={valueText(on ? "On" : "Off")}
        onClick={andClose(close, () => s.onPick(on ? null : s.tracks[0].lang))}
      />
    );
  }
  const current = s.tracks.find((t) => t.lang === s.enabledLang);
  return (
    <MusicMenuSubmenuRow tone={TONE} icon={icon} label="Subtitles" value={current?.label ?? "Off"} onClick={() => go("subtitles")} />
  );
}

export function PlayerMenuMainPage(p: PageProps & { eqValue: string }) {
  const { a, go, close } = p;
  return (
    <>
      <MusicMenuSection label="Watch">
        <SubtitlesRow {...p} />
        <MusicMenuSubmenuRow tone={TONE} icon={lucide(SlidersVertical)} label="Equalizer" value={p.eqValue} onClick={() => go("equalizer")} />
        <MusicMenuRow tone={TONE} icon={lucide(Layers)} label="Up next" active={a.upNext.active} onClick={andClose(close, a.upNext.onToggle)} />
      </MusicMenuSection>
      <SequenceRows {...p} />
      {hasMorePage(a) && (
        <MusicMenuSection label="More">
          <MusicMenuSubmenuRow tone={TONE} icon={lucide(Ellipsis)} label="More" value="" onClick={() => go("more")} />
        </MusicMenuSection>
      )}
    </>
  );
}

export function PlayerMenuMorePage({ a, go, back, close }: PageProps) {
  return (
    <>
      <PlayerMenuPageHeader title="More" onBack={back} />
      {(a.comments || a.onCopyTranscript) && (
        <MusicMenuSection label="About this video">
          {a.comments && (
            <MusicMenuRow
              tone={TONE}
              icon={lucide(MessageSquare)}
              label="Description and comments"
              active={a.comments.active}
              onClick={andClose(close, a.comments.onToggle)}
            />
          )}
          {a.onCopyTranscript && (
            <MusicMenuSubmenuRow tone={TONE} icon={iconify("tabler:file-text")} label="Copy transcript" value="" onClick={() => go("transcript")} />
          )}
        </MusicMenuSection>
      )}
      {a.onRefreshSponsorBlock && (
        <MusicMenuSection label="SponsorBlock">
          <MusicMenuRow tone={TONE} icon={lucide(RefreshCw)} label="Refresh SponsorBlock" onClick={andClose(close, a.onRefreshSponsorBlock)} />
        </MusicMenuSection>
      )}
    </>
  );
}

export function PlayerMenuSubtitlesPage({ a, back, close }: PageProps) {
  const s = a.subtitles;
  if (!s) return null;
  return (
    <>
      <PlayerMenuPageHeader title="Subtitles" onBack={back} />
      <MusicMenuSection label="Subtitles">
        <MusicMenuRow tone={TONE} label="Off" active={s.enabledLang == null} trailing={checkMark(s.enabledLang == null)} onClick={andClose(close, () => s.onPick(null))} />
        {s.tracks.map((t) => (
          <MusicMenuRow
            key={t.lang + t.src}
            tone={TONE}
            label={t.label}
            active={s.enabledLang === t.lang}
            trailing={checkMark(s.enabledLang === t.lang)}
            onClick={andClose(close, () => s.onPick(t.lang))}
          />
        ))}
      </MusicMenuSection>
    </>
  );
}

export function PlayerMenuTranscriptPage({ a, back, close }: PageProps) {
  const copy = a.onCopyTranscript;
  if (!copy) return null;
  return (
    <>
      <PlayerMenuPageHeader title="Copy transcript" onBack={back} />
      <MusicMenuSection label="Copy transcript">
        {transcriptRowsFor(a.file).map(([variant, label, RowIcon]) => (
          <MusicMenuRow key={variant} tone={TONE} icon={lucide(RowIcon)} label={label} onClick={andClose(close, () => copy(variant))} />
        ))}
      </MusicMenuSection>
    </>
  );
}
