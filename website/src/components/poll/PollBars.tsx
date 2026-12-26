import { useEffect, useRef, useState } from "react";

export interface PollBar {
  id: string;
  label: string;
  /** 0 to 1. */
  share: number;
}

const EASE = "cubic-bezier(0.16, 1, 0.3, 1)";

/** True from the first time the element scrolls into view, so result bars fill where they are seen. */
export function useSeenOnce<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setSeen(true);
      io.disconnect();
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return { ref, seen };
}

/** Result bars that fill once they scroll into view; `picked` gets the accent. */
export default function PollBars({ bars, picked, className = "" }: { bars: PollBar[]; picked: string | null; className?: string }) {
  const { ref, seen: shown } = useSeenOnce<HTMLUListElement>();

  return (
    <ul ref={ref} className={`flex flex-col gap-2 ${className}`}>
      {bars.map((o) => {
        const on = picked === o.id;
        return (
          <li key={o.id} className="relative overflow-hidden rounded-xl bg-rf-surface">
            <div
              className={`absolute inset-0 origin-left motion-reduce:transition-none ${on ? "bg-[color-mix(in_srgb,var(--color-rf-accent)_30%,var(--color-rf-surface))]" : "bg-rf-raised"}`}
              style={{ transform: `scaleX(${shown ? o.share : 0})`, transition: `transform 700ms ${EASE}` }}
            />
            <div className="relative flex items-center justify-between gap-4 px-4 py-3.5">
              <span className={`text-[15px] ${on ? "font-semibold text-rf-accent" : "text-rf-text"}`}>{o.label}</span>
              <span className="text-sm tabular-nums text-rf-text-muted">{Math.round(o.share * 100)}%</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
