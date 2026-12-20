import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m } from "motion/react";
import { Check, RfIcon } from "./icons";
import { DUR, useStaggerMenu } from "../motion";

type Props = {
  speed: number;
  speeds: readonly number[];
  /** Which way the list opens from the pill. */
  grow: "up" | "down";
  onSpeed: (s: number) => void;
};

function label(s: number): string {
  return `${s}×`;
}

/** Speed pill with an option list that floats over it. */
export function SpeedMenu({ speed, speeds, grow, onSpeed }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menu = useStaggerMenu(grow === "up" ? 1 : -1);
  const listVariants = {
    open: { ...menu.list.open, opacity: 1, transition: { ...menu.list.open.transition, opacity: { duration: DUR.fadeIn } } },
    closed: { ...menu.list.closed, opacity: 0, transition: { ...menu.list.closed.transition, opacity: { duration: DUR.fadeOut } } },
  };

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="ph-speed" data-grow={grow}>
      <span className="ph-util ph-speed-size" aria-hidden>
        <RfIcon name="gauge" size={16} />
        {label(speed)}
      </span>
      <button
        type="button"
        className="ph-util ph-speed-pill ph-speed-panel"
        aria-label={`Playback speed ${label(speed)}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        tabIndex={open ? -1 : 0}
        data-open={open ? "" : undefined}
        onClick={() => setOpen(true)}
      >
        <RfIcon name="gauge" size={16} />
        <span className="ph-cap">{label(speed)}</span>
      </button>
      <AnimatePresence>
        {open ? (
          <m.div
            key="list"
            className="ph-speed-list"
            role="listbox"
            aria-label="Playback speed"
            variants={listVariants}
            initial={menu.initial}
            animate={menu.animate}
            exit={menu.exit}
          >
            {speeds.map((s) => (
              <m.button
                key={s}
                variants={menu.item}
                type="button"
                role="option"
                aria-selected={s === speed}
                className={`ph-speed-opt${s === speed ? " ph-speed-opt--on" : ""}`}
                onClick={() => {
                  onSpeed(s);
                  setOpen(false);
                }}
              >
                <span className="ph-cap">{s === 1 ? "Normal" : label(s)}</span>
                {s === speed ? <Check size={16} strokeWidth={2.5} /> : null}
              </m.button>
            ))}
          </m.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
