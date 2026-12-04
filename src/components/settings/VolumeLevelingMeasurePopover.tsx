import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { OVERLAY_Z_CLASS } from "../../lib/overlayZIndex";
import { motionDuration, overlayPanelTransition } from "../../lib/overlayMotion";

type LibraryStatus = {
  total: number;
  measured: number;
  running: boolean;
  batchDone: number;
  batchTotal: number;
  secPerFile: number | null;
};

const fmt = (n: number) => n.toLocaleString();
const TITLE = "Even out older files";
/** Matches the queue's pause between files. */
const PAUSE_SEC = 0.15;

function fmtDuration(sec: number): string {
  if (sec < 60) return "under a minute";
  const min = Math.round(sec / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

const PAD = 10;
const GAP = 8;
const RING_R = 10;
const RING_C = 2 * Math.PI * RING_R;

function useLibraryStatus() {
  const [status, setStatus] = useState<LibraryStatus | null>(null);
  const refresh = useCallback(() => {
    void invoke<LibraryStatus>("loudness_library_status").then(setStatus, () => {});
  }, []);
  useEffect(() => {
    refresh();
    const off = listen("loudness-progress", refresh);
    return () => void off.then((f) => f());
  }, [refresh]);
  const start = () => void invoke<LibraryStatus>("loudness_measure_library").then(setStatus, () => {});
  const stop = () => void invoke("loudness_stop").then(refresh, () => {});
  return { status, start, stop };
}

/** Circular info button in the Volume leveling row; its panel measures the existing library ahead of playback. */
export function VolumeLevelingMeasurePopover() {
  const { status, start, stop } = useLibraryStatus();
  const reduceMotion = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ left: 0, top: 0 });
  const [placed, setPlaced] = useState(false);
  // The panel portals to body, outside the dialog that may redeclare the accent (Music mode).
  const [accent, setAccent] = useState("");

  const running = status?.running ?? false;
  const remaining = status ? Math.max(0, status.total - status.measured) : 0;
  const frac = running && status && status.batchTotal > 0 ? status.batchDone / status.batchTotal : 0;

  useLayoutEffect(() => {
    if (!open || !triggerRef.current || !panelRef.current) {
      setPlaced(false);
      return;
    }
    const t = triggerRef.current.getBoundingClientRect();
    const p = panelRef.current.getBoundingClientRect();
    const below = window.innerHeight - t.bottom - PAD >= p.height + GAP;
    const left = Math.min(Math.max(t.right - p.width, PAD), window.innerWidth - p.width - PAD);
    const top = below ? t.bottom + GAP : Math.max(PAD, t.top - p.height - GAP);
    setAccent(getComputedStyle(triggerRef.current).getPropertyValue("--accent").trim());
    setPos({ left, top });
    setPlaced(true);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (panelRef.current?.contains(t) || triggerRef.current?.contains(t)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("mousedown", onDown, true);
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("mousedown", onDown, true);
    };
  }, [open]);

  const per = status?.secPerFile ?? null;
  const eta = (files: number) => (per == null ? "" : `, about ${fmtDuration(files * (per + PAUSE_SEC))}`);
  const label = !status
    ? ""
    : running
      ? `${fmt(status.batchDone)} of ${fmt(status.batchTotal)} done${eta(status.batchTotal - status.batchDone)}${per == null ? "" : " left"}`
      : remaining === 0
        ? "All set. New downloads are done on their own."
        : `${fmt(remaining)} ${remaining === 1 ? "file" : "files"} from before this update${eta(remaining)}. New downloads are done on their own.`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={TITLE}
        data-tooltip={open ? undefined : running ? label : TITLE}
        className={`relative grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors duration-150 ${
          open || running ? "text-stone-200" : "text-stone-500 hover:text-stone-300"
        } hover:bg-white/5`}
      >
        {/* Progress draws on the info icon's own circle, so ring and glyph share one center. */}
        <svg viewBox="0 0 24 24" width={18} height={18} fill="none" strokeWidth={2} strokeLinecap="round" aria-hidden>
          <circle
            cx="12"
            cy="12"
            r={RING_R}
            stroke="currentColor"
            className={`transition-opacity duration-300 ${running ? "opacity-30" : "opacity-100"}`}
          />
          <circle
            cx="12"
            cy="12"
            r={RING_R}
            transform="rotate(-90 12 12)"
            className={`stroke-[color:var(--accent)] transition-[stroke-dashoffset,opacity] duration-300 ${
              running ? "opacity-100" : "opacity-0"
            }`}
            strokeDasharray={RING_C}
            strokeDashoffset={RING_C * (1 - (running ? Math.max(0.02, frac) : 0))}
          />
          <path d="M12 16v-4M12 8h.01" stroke="currentColor" />
        </svg>
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open ? (
              <motion.div
                ref={panelRef}
                role="dialog"
                aria-label={TITLE}
                initial={{ opacity: 0, y: -8, scale: 0.98 }}
                animate={{ opacity: placed ? 1 : 0, y: placed ? 0 : -8, scale: placed ? 1 : 0.98 }}
                exit={{ opacity: 0, y: -6, scale: 0.98 }}
                transition={motionDuration(reduceMotion, overlayPanelTransition)}
                style={{ left: pos.left, top: pos.top, ...(accent ? { "--accent": accent } : null) }}
                className={`fixed w-[300px] rounded-[20px] bg-[color:var(--rf-surface)] p-4 shadow-[0_10px_28px_rgba(0,0,0,0.45)] ${OVERLAY_Z_CLASS.menus}`}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 text-[13px] font-semibold text-stone-50">{TITLE}</p>
                  {running ? (
                    <button type="button" onClick={stop} className="rf-settings-btn">
                      Stop
                    </button>
                  ) : remaining > 0 ? (
                    <button type="button" onClick={start} className="rf-settings-btn">
                      Start
                    </button>
                  ) : null}
                </div>
                <p className="mt-2 text-[12px] leading-relaxed tabular-nums text-stone-400">{label}</p>
                <AnimatePresence initial={false}>
                  {running ? (
                    <motion.div
                      key="bar"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={motionDuration(reduceMotion, overlayPanelTransition)}
                      className="mt-3 h-1 w-full overflow-hidden rounded-full bg-white/10"
                    >
                      <div
                        className="h-full bg-[color:var(--accent)] transition-[width] duration-300"
                        style={{ width: `${frac * 100}%` }}
                      />
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
