import { memo, useState } from "react";
import { Gamepad2 } from "@/components/icons/blade/icons";
import { FallbackImg } from "@/components/ui/FallbackImg";
import { useImageFallback } from "@/components/ui/useImageFallback";
import type { StoreRef } from "../lib/gameInfo";
import { useArtStore, useGameArt } from "../lib/gameArt";
import { cn } from "@/lib/utils";
import { hoverTitleClass } from "./hoverTitleClass";

/** Games without store art get their icon blown up and blurred behind a crisp copy. */
function IconBackdrop({ icon, iconClassName }: { icon: string | null; iconClassName: string }) {
  return (
    <div className="absolute inset-0 overflow-hidden bg-[color:var(--rf-field-raised)]">
      {icon ? (
        <>
          <img
            src={icon}
            alt=""
            draggable={false}
            className="absolute inset-0 h-full w-full scale-150 object-cover opacity-50 blur-2xl"
          />
          <div className="absolute inset-0 flex items-center justify-center">
            <img
              src={icon}
              alt=""
              draggable={false}
              className={cn("rounded-[18%] object-contain", iconClassName)}
            />
          </div>
        </>
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-stone-600">
          <Gamepad2 size={32} />
        </div>
      )}
    </div>
  );
}

/**
 * Shows the image only when it is poster shaped. Wide art (store logos, DLC banners) would have to
 * be cropped and enlarged or letterboxed to fit 2:3, so it gets `fallback` instead.
 */
export function PosterImg({
  src,
  fallback,
  imgClassName,
}: {
  src: string | readonly string[];
  fallback: React.ReactNode;
  imgClassName?: string;
}) {
  const { src: url, onError } = useImageFallback(src);
  const [wide, setWide] = useState<string | null>(null);
  if (!url || wide === url) return <>{fallback}</>;
  return (
    <img
      src={url}
      alt=""
      draggable={false}
      onError={onError}
      onLoad={(e) => {
        const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
        if (w > 0 && w / h > 0.8) setWide(url);
      }}
      className={cn("absolute inset-0 h-full w-full object-cover", imgClassName)}
    />
  );
}

const HOVER_ON = "group-hover:scale-100 group-hover:opacity-100 group-focus-visible:scale-100 group-focus-visible:opacity-100";

/**
 * The library video card hover for game cards: a raised shell grows in behind the card. Without
 * `active` it follows pointer hover and focus; with it (keyboard-driven lists) it follows the prop.
 */
export function RaisedHoverShell({ active, className }: { active?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute -inset-2.5 -z-10 origin-center scale-[0.92] rounded-[22px] bg-[color:var(--rf-well-raised)] opacity-0 transition-[opacity,transform] duration-[220ms] ease-[cubic-bezier(0.16,1,0.3,1)]",
        active === undefined ? HOVER_ON : active && "scale-100 opacity-100",
        className,
      )}
    />
  );
}

type PosterButtonProps = Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "title" | "children"> & {
  poster: React.ReactNode;
  title: React.ReactNode;
  meta?: React.ReactNode;
  active?: boolean;
};

/** Poster tile with the raised hover shell and accent title. */
export function PosterButton({ poster, title, meta, active, className, ...rest }: PosterButtonProps) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "group relative flex min-w-0 flex-col justify-start text-left outline-none",
        active === undefined ? "z-0 hover:z-20 focus-visible:z-20" : active ? "z-20" : "z-0",
        className,
      )}
    >
      <RaisedHoverShell active={active} />
      {poster}
      <span className="mt-2 block min-w-0 px-0.5">
        <span className={cn("block text-[13px] font-semibold transition-colors duration-150", hoverTitleClass(active))}>
          {title}
        </span>
        {meta ? <span className="block truncate text-[11px] text-stone-500">{meta}</span> : null}
      </span>
    </button>
  );
}

/**
 * 2:3 library poster: Steam library art, else the Microsoft Store poster, else (built-ins) a crop
 * of the local splash.
 */
type GameCoverProps = {
  gameId?: string;
  /** Lets a game with no store link borrow a same-name listing's art. */
  name?: string;
  store: StoreRef;
  icon: string | null;
  className?: string;
  imgClassName?: string;
};

export const GameCover = memo(GameCoverView, (a, b) =>
  a.gameId === b.gameId &&
  a.name === b.name &&
  a.icon === b.icon &&
  a.className === b.className &&
  a.imgClassName === b.imgClassName &&
  a.store.steamAppId === b.store.steamAppId &&
  a.store.xboxProductId === b.store.xboxProductId,
);

function GameCoverView({ gameId, name, store, icon, className, imgClassName }: GameCoverProps) {
  const ref = useArtStore(gameId ?? null, name, store);
  const sources = useGameArt(gameId ?? null, ref).cover;
  const fallback = <IconBackdrop icon={icon} iconClassName="h-[38%] w-[38%]" />;
  return (
    <div className={cn("rf-art-clip relative aspect-[2/3]", className)}>
      {sources.length ? (
        <PosterImg key={sources.join("|")} src={sources} fallback={fallback} imgClassName={imgClassName} />
      ) : (
        fallback
      )}
    </div>
  );
}

/** Wide banner behind the overview header. */
export function GameHero({ sources, icon }: { sources: string[]; icon: string | null }) {
  const fallback = <IconBackdrop icon={icon} iconClassName="hidden" />;
  return (
    <div className="absolute inset-0">
      {sources.length ? (
        <FallbackImg
          key={sources.join("|")}
          src={sources}
          fallback={fallback}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        fallback
      )}
    </div>
  );
}
