import { ArrowUpRight } from "lucide-react";
import type { WhatsNewTile } from "@/lib/whatsNew";
import { AREAS, FALLBACK_AREA } from "./areas";
import { rowCols } from "./rowCols";

/** A card led by its area's art: the picture names the feature, the line under it says where. */
function ArtTile({ tile, onGo }: { tile: WhatsNewTile; onGo: (go: () => void) => void }) {
  const { Icon, go, cta, art: Art } = AREAS[tile.key] ?? FALLBACK_AREA;
  const body = (
    <>
      <span className="relative flex h-[96px] items-center justify-center bg-[color:var(--rf-field-raised)] transition-colors duration-300 group-hover:bg-[color:var(--rf-field-hover)]">
        {Art ? <Art /> : <Icon size={26} className="text-[color:var(--accent)]" />}
      </span>
      <span className="block px-4 pb-4 pt-3">
        <span className="flex items-center gap-2">
          <Icon size={15} strokeWidth={2.25} className="shrink-0 text-[color:var(--accent)]" aria-hidden />
          <span className="min-w-0 flex-1 text-[14px] font-semibold text-stone-50">{tile.label}</span>
          {go ? (
            <ArrowUpRight
              size={15}
              strokeWidth={2.5}
              className="shrink-0 text-stone-600 transition-colors duration-150 group-hover:text-stone-200"
              aria-hidden
            />
          ) : null}
        </span>
        <span className="mt-1.5 block text-[12px] leading-relaxed text-stone-400">{tile.text}</span>
      </span>
    </>
  );
  const shell = "rf-wn-tile flex flex-col overflow-hidden rounded-[16px] bg-[color:var(--rf-field)] text-left";
  if (!go) return <div className={shell}>{body}</div>;
  return (
    <button
      type="button"
      data-tooltip={cta}
      onClick={() => onGo(go)}
      className={`group ${shell} transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none active:scale-[0.985]`}
    >
      {body}
    </button>
  );
}

export function ArtTileRow({ tiles, onGo }: { tiles: WhatsNewTile[]; onGo: (go: () => void) => void }) {
  return (
    <div className={`grid grid-cols-1 gap-3 ${rowCols(tiles.length)}`}>
      {tiles.map((tile, i) => (
        <ArtTile key={tile.key + i} tile={tile} onGo={onGo} />
      ))}
    </div>
  );
}
