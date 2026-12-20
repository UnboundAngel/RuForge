import { ArrowUpRight, Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type { WhatsNewTile } from "@/lib/whatsNew";
import { AREAS, FALLBACK_AREA } from "./areas";
import { ArtTileRow } from "./ArtTiles";
import { rowCols } from "./rowCols";

type Handlers = {
  onGo: (go: () => void) => void;
  onPreview: (key: string) => void;
};

/** The first area with a stage gets it; its tile leaves the list, since the stage carries its label and text. */
function splitStage(tiles: WhatsNewTile[]) {
  const owner = tiles.find((t) => AREAS[t.key]?.stage);
  return { owner, listed: owner ? tiles.filter((t) => t !== owner) : tiles };
}

/** The first area with a clip leads the page; the rest drop to the list. */
function splitLead(tiles: WhatsNewTile[]) {
  const lead = tiles.find((t) => AREAS[t.key]?.clip);
  return { lead, rest: lead ? tiles.filter((t) => t !== lead) : tiles };
}

/** A lead clip sits beside the stage with the rest below; without one, the stage leads and the first tiles stack beside it. */
export function TileGrid({ tiles, onGo, onPreview }: { tiles: WhatsNewTile[] } & Handlers) {
  const { owner, listed } = splitStage(tiles);
  const { lead, rest } = splitLead(listed);
  const Stage = owner ? AREAS[owner.key]?.stage : undefined;
  const stage = Stage && owner ? <Stage tile={owner} onGo={onGo} /> : null;
  if (lead) {
    return (
      <>
        <div className="flex flex-col gap-3 sm:h-[252px] sm:flex-row">
          <LeadFeature tile={lead} onPreview={onPreview} />
          {stage}
        </div>
        {rest.length > 0 ? (
          <>
            <p className="mb-2.5 mt-5 text-[10px] font-bold uppercase tracking-[0.16em] text-stone-500">Also new</p>
            <FeatureList tiles={rest} onGo={onGo} onPreview={onPreview} />
          </>
        ) : null}
      </>
    );
  }
  if (stage && owner && AREAS[owner.key]?.wide) {
    return (
      <>
        {stage}
        {rest.length > 0 ? (
          <div className="mt-3">
            <ArtTileRow tiles={rest} onGo={onGo} />
          </div>
        ) : null}
      </>
    );
  }
  return (
    <>
      <div className="flex flex-col gap-3 sm:min-h-[252px] sm:flex-row">
        {stage ? <div className="flex">{stage}</div> : null}
        <div className="min-w-0 flex-1">
          <FeatureList tiles={rest.slice(0, BESIDE_STAGE)} onGo={onGo} onPreview={onPreview} beside />
        </div>
      </div>
      {rest.length > BESIDE_STAGE ? (
        <div className="mt-3">
          <FeatureList tiles={rest.slice(BESIDE_STAGE)} onGo={onGo} onPreview={onPreview} />
        </div>
      ) : null}
    </>
  );
}

function LeadFeature({ tile, onPreview }: { tile: WhatsNewTile; onPreview: (key: string) => void }) {
  const reduced = useReducedMotion();
  const clip = AREAS[tile.key]?.clip;
  if (!clip) return null;
  return (
    <button
      type="button"
      onClick={() => onPreview(tile.key)}
      className="group relative block aspect-[2/1] min-w-0 flex-1 overflow-hidden rounded-[14px] bg-[color:var(--rf-field)] text-left focus-visible:outline-none sm:aspect-auto"
    >
      {reduced ? (
        <img src={clip.poster} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />
      ) : (
        <video
          src={clip.src}
          poster={clip.poster}
          muted
          autoPlay
          loop
          playsInline
          preload="auto"
          tabIndex={-1}
          disablePictureInPicture
          disableRemotePlayback
          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.025]"
        />
      )}
      <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" aria-hidden />
      <span className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/10 to-transparent" aria-hidden />
      <span className="absolute inset-x-0 bottom-0 flex items-end gap-5 px-5 pb-4">
        <span className="min-w-0 flex-1">
          <span className="block font-display text-[22px] font-bold leading-tight tracking-tight text-white">
            {tile.label}
          </span>
          <span className="mt-1 line-clamp-3 max-w-[64ch] text-[12px] leading-relaxed text-white/80">
            {tile.text}
          </span>
        </span>
        <span className="mb-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-white text-black transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
          <Play size={15} strokeWidth={2.5} fill="currentColor" className="translate-x-px" aria-hidden />
        </span>
      </span>
    </button>
  );
}

type Fit = {
  /** Alone on a full-width row: label and text share one line instead of leaving the right half empty. */
  inline?: boolean;
  /** Stretched taller than its text: content sits in the middle so the slack splits evenly. */
  center?: boolean;
  /** One of only two tiles in the release: they carry the page, so they read as headlines. */
  big?: boolean;
};

function Feature({ tile, onGo, onPreview, inline, center, big }: { tile: WhatsNewTile } & Handlers & Fit) {
  const { Icon, go, cta, clip } = AREAS[tile.key] ?? FALLBACK_AREA;
  const action = !!(go || clip);
  const Hint = clip ? Play : ArrowUpRight;
  const icon = <Icon size={big ? 19 : 16} strokeWidth={2.25} className="shrink-0 text-[color:var(--accent)]" aria-hidden />;
  const label = (
    <span
      className={
        big
          ? "font-display text-[19px] font-bold leading-tight tracking-tight text-white"
          : "text-[13.5px] font-semibold text-stone-50"
      }
    >
      {tile.label}
    </span>
  );
  const textClass = `${big ? "text-[13px]" : "text-[12px]"} leading-relaxed text-stone-400`;
  const hint = action ? (
    <Hint
      size={clip ? 12 : 15}
      strokeWidth={2.5}
      fill={clip ? "currentColor" : "none"}
      className="shrink-0 text-stone-600 transition-colors duration-150 group-hover:text-stone-200"
      aria-hidden
    />
  ) : null;
  const body = inline ? (
    <>
      {icon}
      <span className="shrink-0">{label}</span>
      <span className={`min-w-0 flex-1 ${textClass}`}>{tile.text}</span>
      {hint}
    </>
  ) : (
    <>
      <span className={`flex items-center ${big ? "gap-2.5" : "gap-2"}`}>
        {icon}
        <span className="min-w-0 flex-1">{label}</span>
        {hint}
      </span>
      <span className={`${big ? "mt-2" : "mt-1.5"} block ${textClass}`}>{tile.text}</span>
    </>
  );
  const shell = `rf-wn-tile flex rounded-[14px] bg-[color:var(--rf-field)] px-4 py-3.5 text-left ${inline ? "items-center gap-x-3" : "flex-col"} ${center ? "justify-center" : ""}`;
  if (!action) return <div className={shell}>{body}</div>;
  return (
    <button
      type="button"
      data-tooltip={clip ? "Watch preview" : cta}
      onClick={() => (clip ? onPreview(tile.key) : go && onGo(go))}
      className={`group ${shell} transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-[color:var(--rf-field-raised)] focus-visible:bg-[color:var(--rf-field-raised)] focus-visible:outline-none active:scale-[0.985]`}
    >
      {body}
    </button>
  );
}

/** Most tiles that sit beside the release stage; the rest run full width below it. */
const BESIDE_STAGE = 4;

function FeatureList({
  tiles,
  onGo,
  onPreview,
  beside,
}: { tiles: WhatsNewTile[]; beside?: boolean } & Handlers) {
  // Beside the stage the column is narrow: up to 3 stack, 4 pair up, and the rows stretch to the stage's height.
  const cols = beside
    ? tiles.length === 4
      ? "h-full sm:grid-cols-2"
      : "h-full"
    : rowCols(tiles.length);
  return (
    <div className={`grid grid-cols-1 gap-3 ${cols}`}>
      {tiles.map((tile, i) => (
        <Feature
          key={tile.key + i}
          tile={tile}
          onGo={onGo}
          onPreview={onPreview}
          inline={!beside && tiles.length === 1}
          center={beside && tiles.length < 4}
          big={beside && tiles.length <= 2}
        />
      ))}
    </div>
  );
}
