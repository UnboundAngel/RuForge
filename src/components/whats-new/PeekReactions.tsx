import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { motion, useReducedMotion } from "motion/react";
import { OVERLAY_EASE } from "@/lib/overlayMotion";

type Reactions = { counts: Record<string, number>; picked: string | null };

const REACTIONS = [
  { id: "fire", emoji: "🔥", label: "Let's go" },
  { id: "starstruck", emoji: "🤩", label: "Can't wait" },
  { id: "eyes", emoji: "👀", label: "Watching this" },
] as const;

const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

function applyPick(prev: Reactions, next: string | null): Reactions {
  const counts = { ...prev.counts };
  if (prev.picked) counts[prev.picked] = Math.max(0, (counts[prev.picked] ?? 0) - 1);
  if (next) counts[next] = (counts[next] ?? 0) + 1;
  return { counts, picked: next };
}

/** Hype pill on a sneak peek: one reaction per install, tap it again to take it back. Inline lays it out as a row in the flow. */
export function PeekReactions({ peek, inline = false }: { peek: string; inline?: boolean }) {
  const [state, setState] = useState<Reactions>({ counts: {}, picked: null });
  const [pop, setPop] = useState<{ id: string; n: number } | null>(null);
  const reduce = useReducedMotion();
  // Only the newest answer lands, so fast taps never flicker back to an older pick.
  const seq = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const mine = ++seq.current;
    invoke<Reactions>("peek_reactions", { peek })
      .then((r) => {
        if (seq.current === mine) setState(r);
      })
      .catch(() => {});
  }, [peek]);

  const react = (id: string) => {
    const before = stateRef.current;
    const next = before.picked === id ? null : id;
    setState(applyPick(before, next));
    if (next) setPop((p) => ({ id, n: (p?.n ?? 0) + 1 }));
    const mine = ++seq.current;
    invoke<Reactions>("peek_react", { peek, reaction: next })
      .then((r) => {
        if (seq.current === mine) setState(r);
      })
      .catch(() => {
        if (seq.current === mine) setState(before);
      });
  };

  return (
    <div
      className={`z-10 flex gap-0.5 rounded-[18px] bg-black/85 p-1 ring-1 ring-white/10 backdrop-blur-md ${
        inline ? "relative flex-row" : "absolute bottom-3 right-3 flex-col items-stretch shadow-[0_8px_20px_rgb(10_3_28/0.6)]"
      }`}
    >
      {REACTIONS.map(({ id, emoji, label }) => {
        const count = state.counts[id] ?? 0;
        const on = state.picked === id;
        return (
          <button
            key={id}
            type="button"
            onClick={() => react(id)}
            aria-pressed={on}
            aria-label={label}
            data-tooltip={label}
            data-tooltip-caret
            data-tooltip-side={inline ? "top" : "left"}
            className={`group flex h-7 items-center gap-1 rounded-full px-2 transition-colors duration-200 ${
              on ? "bg-white/15" : "hover:bg-white/[0.07]"
            }`}
          >
            <motion.span
              key={pop?.id === id ? pop.n : 0}
              initial={{ scale: 1 }}
              animate={pop?.id === id && !reduce ? { scale: [1, 1.45, 1] } : { scale: 1 }}
              transition={{ duration: 0.4, ease: OVERLAY_EASE }}
              className="text-[14px] leading-none"
              aria-hidden
            >
              {emoji}
            </motion.span>
            {count > 0 ? (
              <span className={`text-[11px] font-semibold tabular-nums ${on ? "text-white" : "text-white/60"}`}>
                {compact.format(count)}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
