import { useId, useLayoutEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { useCardNotesPreview } from "@/lib/cardNotesPreview";
import "../../../styles/achievements-back.css";
import { lookFor, markFor, type AchievementRank, type AchievementTier } from "../achievementCatalog";
import { paintAchievementTexture } from "../achievementTextures";
import { AchievementMark } from "../AchievementMark";
import { localImageSrc } from "@/lib/localImageSrc";
import { CARD_NOTES, NOTE_SIGNATURE } from "./cardNotes";
import { CHANNEL_TOKEN, useNoteChannel } from "./noteChannel";
import { PLAYLIST_TOKEN, useNotePlaylist } from "./notePlaylist";
import { RANK_TINT } from "./rankTint";

// A wax seal's wavy rim, in card design units around the card's center.
const SEAL = (() => {
  const steps = 120;
  const pts = Array.from({ length: steps }, (_, k) => {
    const a = (k / steps) * Math.PI * 2;
    const r = 31 + 1.6 * Math.cos(a * 18) + 0.8 * Math.sin(a * 7);
    return `${(100 + r * Math.cos(a)).toFixed(2)} ${(140 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
})();

const ROSETTE = (() => {
  const points = 48;
  const pts = Array.from({ length: points }, (_, k) => {
    const a = (k / points) * Math.PI * 2;
    const r = k % 2 ? 41 : 50;
    return `${(100 + r * Math.cos(a)).toFixed(2)} ${(140 + r * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
})();

const PIPS: [number, number][] = [[100, 15], [100, 265], [15, 140], [185, 140]];
const CORNERS: [number, number, number, number][] = [[19, 19, 1, 1], [181, 19, -1, 1], [19, 261, 1, -1], [181, 261, -1, -1]];
const pip = ([x, y]: [number, number], r: number) => `M${x} ${y - r}L${x + r} ${y}L${x} ${y + r}L${x - r} ${y}Z`;

type NoteWord = { name: string; color: string | null };

/** `{word}` in a note is written in the RuForge logo's colors; `[playlist]` and `[channel]` become the user's own, in their art's color. */
function noteText(note: string, fills: Record<string, NoteWord | null>): ReactNode[] {
  return note.split(/(\[playlist\]|\[channel\])/).flatMap((chunk, c) => {
    if (c % 2) {
      const fill = fills[chunk];
      // Still loading: leave the gap rather than flash the placeholder.
      if (!fill) return [];
      return [
        <span key={`w${c}`} className="ach-note-word" style={fill.color ? ({ "--word": fill.color } as CSSProperties) : undefined}>
          {fill.name}
        </span>,
      ];
    }
    return chunk.split(/\{([^}]+)\}/).map((part, i) =>
      i % 2 ? (
        <span key={`${c}-${i}`} className="ach-note-logo">
          {part}
        </span>
      ) : (
        part
      ),
    );
  });
}

// The front's own art as the back's ground, so both sides read as one card. Same cache key as the face, so no repaint.
function BackGround({ rank }: { rank: AchievementRank }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    const host = c?.parentElement;
    if (!c || !host) return;
    let last = "";
    const paint = () => {
      const key = `${host.clientWidth}x${host.clientHeight}`;
      if (key === last) return;
      last = key;
      paintAchievementTexture(c, lookFor(rank, "card"), host.clientWidth, host.clientHeight);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(host);
    return () => ro.disconnect();
  }, [rank]);
  return <canvas ref={ref} className="ach-back-tex" aria-hidden />;
}

/** The back of a tier card, drawn like a playing card's: card stock edge, a lattice field over the front's art,
 *  and a framed center. Collected tiers carry a handwritten note there; locked ones stay sealed. */
export function CardBack({ tier, collected }: { tier: AchievementTier; collected: boolean }) {
  const id = `achb${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const previewNotes = useCardNotesPreview();
  const note = collected || previewNotes ? CARD_NOTES[tier.id] : undefined;
  const playlist = useNotePlaylist(note?.includes(PLAYLIST_TOKEN) ? RANK_TINT[tier.rank] : null);
  const channel = useNoteChannel(!!note?.includes(CHANNEL_TOKEN));

  let center: ReactNode;
  if (note) {
    center = (
      <div className="ach-note">
        {playlist?.cover ? <img className="ach-note-cover" src={localImageSrc(playlist.cover, { thumb: true })} alt="" draggable={false} /> : null}
        <p>{noteText(note, { [PLAYLIST_TOKEN]: playlist, [CHANNEL_TOKEN]: channel })}</p>
        <span>{NOTE_SIGNATURE}</span>
      </div>
    );
  } else {
    center = (
      <div className="ach-back-mark">
        <AchievementMark family={markFor(tier)} />
      </div>
    );
  }

  return (
    <div className="ach-back" data-sealed={!note || undefined} style={{ "--tint": RANK_TINT[tier.rank] } as CSSProperties} aria-hidden={!note}>
      <BackGround rank={tier.rank} />
      <svg className="ach-back-art" viewBox="0 0 200 280" preserveAspectRatio="none" aria-hidden>
        <defs>
          <pattern id={`${id}l`} width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45 100 140)">
            <path d="M0 5H10M5 0V10" className="ach-back-lattice" />
            <rect x="3.3" y="3.3" width="3.4" height="3.4" className="ach-back-dot" />
            <circle cx="0" cy="0" r="0.8" className="ach-back-dot" />
            <circle cx="10" cy="10" r="0.8" className="ach-back-dot" />
          </pattern>
          <radialGradient id={`${id}s`} cx="42%" cy="38%" r="70%">
            <stop offset="0" className="ach-back-seal-hi" />
            <stop offset="1" className="ach-back-seal-lo" />
          </radialGradient>
        </defs>
        <rect x="9" y="9" width="182" height="262" rx="8" className="ach-back-ground" />
        <rect x="4.5" y="4.5" width="191" height="271" rx="11" className="ach-back-stock" />
        <rect x="9" y="9" width="182" height="262" rx="8" fill={`url(#${id}l)`} />
        <rect x="15" y="15" width="170" height="250" rx="5" className="ach-back-frame" />
        <rect x="19" y="19" width="162" height="242" rx="3" className="ach-back-frame ach-back-frame-thin" />
        {PIPS.map((p) => (
          <path key={p.join()} d={pip(p, 3.6)} className="ach-back-pip" />
        ))}
        {CORNERS.map(([x, y, sx, sy]) => (
          <g key={`${x} ${y}`} transform={`translate(${x} ${y}) scale(${sx} ${sy})`}>
            <path d="M0 0H20A20 20 0 0 1 0 20Z" className="ach-back-fan" />
            <path d="M13 0A13 13 0 0 1 0 13M20 0A20 20 0 0 1 0 20" className="ach-back-fan-line" />
            <path d={pip([6, 6], 2.6)} className="ach-back-pip" />
          </g>
        ))}
        {note ? null : (
          <>
            <path d={ROSETTE} className="ach-back-rosette" />
            <circle cx="100" cy="140" r="38" className="ach-back-halo" />
            <path d={SEAL} fill={`url(#${id}s)`} />
            <circle cx="100" cy="140" r="24.5" className="ach-back-seal-ring" />
          </>
        )}
      </svg>
      {center}
    </div>
  );
}

/** A card that turns over on `flipped`: the front is whatever is passed, the back is the tier's `CardBack`. */
export function FlipCard({ tier, collected, flipped, children }: { tier: AchievementTier; collected: boolean; flipped: boolean; children: ReactNode }) {
  return (
    <div className="ach-flipbox">
      <div className="ach-flip" data-flipped={flipped || undefined}>
        {children}
        <CardBack tier={tier} collected={collected} />
      </div>
    </div>
  );
}
