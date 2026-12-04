import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { useReducedMotion } from "motion/react";
import type { WhatsNewTile } from "@/lib/whatsNew";
import { BackButton } from "../ui/BackButton";
import { AREAS, type Area } from "./areas";

type Props = {
  tile: WhatsNewTile;
  area: Area;
  /** Every area with a clip, in page order; more than one shows the strip and plays them in sequence. */
  reel: WhatsNewTile[];
  onSwitch: (key: string) => void;
  onBack: () => void;
  onGo: (go: () => void) => void;
  /** Keeps the dialog from jumping when the grid it replaces was taller. */
  minHeight?: number;
};

/** Theater view for one area's clip: the footage unobstructed, its caption on the seam, the other clips beside. */
export function WhatsNewPreview({ tile, area, reel, onSwitch, onBack, onGo, minHeight }: Props) {
  const reduced = useReducedMotion();
  const { go, cta, clip } = area;
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLSpanElement>(null);
  const [paused, setPaused] = useState(false);
  const index = reel.findIndex((t) => t.key === tile.key);
  const next = reel.length > 1 ? reel[(index + 1) % reel.length] : undefined;

  // Per frame through a ref so the bar glides instead of stepping with timeupdate.
  useEffect(() => {
    if (reduced) return;
    let raf = 0;
    const tick = () => {
      const v = videoRef.current;
      const bar = barRef.current;
      if (v && bar && v.duration > 0) bar.style.transform = `scaleX(${v.currentTime / v.duration})`;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const toggle = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) void v.play().catch(() => {});
    else v.pause();
  };

  return (
    <div className="flex flex-col" style={minHeight ? { minHeight } : undefined}>
      <div className="overflow-hidden rounded-[14px] bg-[color:var(--rf-field)]">
        <div className="relative aspect-video w-full bg-black">
          {clip && reduced ? (
            <img src={clip.poster} alt={tile.label} className="absolute inset-0 h-full w-full object-cover" draggable={false} />
          ) : clip ? (
            <video
              ref={videoRef}
              src={clip.src}
              poster={clip.poster}
              muted
              autoPlay
              loop={!next}
              playsInline
              preload="auto"
              tabIndex={-1}
              disablePictureInPicture
              disableRemotePlayback
              onPlay={() => setPaused(false)}
              onPause={() => setPaused(true)}
              onEnded={() => next && onSwitch(next.key)}
              onClick={toggle}
              className="absolute inset-0 h-full w-full cursor-pointer object-cover"
            />
          ) : null}
          <BackButton onClick={onBack} pill className="absolute left-3 top-3" />
          <span
            className={`pointer-events-none absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white text-black transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${paused ? "scale-100 opacity-100" : "scale-75 opacity-0"}`}
            aria-hidden
          >
            <Play size={20} strokeWidth={2.5} fill="currentColor" className="translate-x-0.5" />
          </span>
        </div>

        {!reduced && clip ? (
          <span className="block h-[3px] bg-[color:var(--rf-field-raised)]" aria-hidden>
            <span ref={barRef} className="block h-full origin-left [transform:scaleX(0)] bg-[color:var(--accent)]" />
          </span>
        ) : null}

        <div className="flex items-center gap-6 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-[20px] font-bold leading-tight tracking-tight text-white">{tile.label}</h3>
            <p className="mt-1 text-[12.5px] leading-relaxed text-stone-400">{tile.text}</p>
          </div>
          {go ? (
            <button
              type="button"
              onClick={() => onGo(go)}
              className="shrink-0 rounded-[var(--radius-input)] bg-[color:var(--accent)] px-4 py-2 text-[12px] font-bold text-[color:var(--rf-on-accent)] transition-[filter,transform] hover:brightness-105 active:scale-[0.98]"
            >
              {cta ?? "Open"}
            </button>
          ) : null}
        </div>
      </div>

      {reel.length > 1 ? (
        <div className="mt-3 flex flex-wrap gap-2">
          {reel.map((t) => {
            const poster = AREAS[t.key]?.clip?.poster;
            const active = t.key === tile.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => !active && onSwitch(t.key)}
                aria-current={active || undefined}
                className={`flex items-center gap-2.5 rounded-[10px] p-1 pr-3.5 text-left transition-[background-color,opacity] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none ${active ? "bg-[color:var(--rf-field)]" : "opacity-55 hover:bg-[color:var(--rf-field)] hover:opacity-100 focus-visible:opacity-100"}`}
              >
                <span className="relative aspect-video w-14 shrink-0 overflow-hidden rounded-[6px] bg-[color:var(--rf-field-raised)]">
                  {poster ? <img src={poster} alt="" className="h-full w-full object-cover" draggable={false} /> : null}
                </span>
                <span className="truncate text-[12.5px] font-semibold text-stone-50">{t.label}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
