import { openExternalUrl } from "@/lib/openExternal";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { GameDetails } from "../lib/gameInfo";
import type { StoreLink } from "./gameStoreLinks";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { EdgeSquishScroll } from "@/components/ui/EdgeSquishScroll";

export function ScreenshotGallery({ details }: { details: GameDetails }) {
  const [index, setIndex] = useState(0);
  const shots = details.screenshots;
  const current = shots[Math.min(index, shots.length - 1)];
  if (!current) return null;
  return (
    <div className="space-y-3">
      <div className="rf-art-clip relative aspect-video bg-[color:var(--rf-field)] [--rf-art-r:18px]">
        <FallbackImg
          key={current.full}
          src={[current.full, current.thumb]}
          className="absolute inset-0 h-full w-full object-cover"
        />
      </div>
      <EdgeSquishScroll arrows wrapItems={false} contentClassName="gap-2.5">
        {shots.map((s, i) => (
          <button
            key={s.thumb}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={`Screenshot ${i + 1}`}
            className={cn(
              "relative aspect-video w-[112px] shrink-0 overflow-hidden rounded-[10px] transition-opacity @4xl/gp:w-[132px] @7xl/gp:w-[168px] @7xl/gp:rounded-[12px]",
              i === index ? "opacity-100" : "opacity-45 hover:opacity-80",
            )}
          >
            <FallbackImg data-squish-cover src={s.thumb} className="h-full w-full object-cover" />
          </button>
        ))}
      </EdgeSquishScroll>
    </div>
  );
}

/** Round link buttons for the header, next to the title. */
export function StoreLinkButtons({ links }: { links: StoreLink[] }) {
  if (!links.length) return null;
  return (
    <div className="flex items-center gap-1.5">
      {links.map((l) => (
        <button
          key={l.url}
          type="button"
          onClick={() => void openExternalUrl(l.url)}
          data-tooltip={l.label}
          aria-label={l.label}
          className="flex h-9 items-center gap-2 rounded-full bg-white/[0.07] px-3.5 text-[12px] font-semibold text-stone-200 backdrop-blur-md transition-colors hover:bg-white/[0.13] hover:text-stone-50 active:scale-[0.97]"
        >
          <l.icon size={14} />
          {l.short}
        </button>
      ))}
    </div>
  );
}
