import { useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pipette, RotateCcw } from "lucide-react";
import "../../styles/accent-picker.css";
import { usePopoverDismiss } from "../../hooks/usePopoverDismiss";
import { DEFAULT_ACCENT, hexToHsv, hsvToHex, hueHex, parseHex, type Hsv } from "../../lib/accentColorMath";
import { startAreaDrag } from "../../lib/areaPointerDrag";
import { clamp } from "../../lib/clamp";
import { OVERLAY_Z_CLASS } from "../../lib/overlayZIndex";
import { motionDuration, overlayPanelTransition } from "../../lib/overlayMotion";
import { cn } from "../../lib/utils";
import { SettingsButton } from "./SettingsButton";

const PRESETS = ["#EDCF9B", "#F0A070", "#E07A5F", "#A8C686", "#7EB8C9", "#8FA8D8", "#C4A1E0", "#E8D5C4"] as const;

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };
const EyeDropper =
  typeof window === "undefined" ? undefined : (window as unknown as { EyeDropper?: EyeDropperCtor }).EyeDropper;

const PAD = 10;
const GAP = 10;

/** Enter/exit nudge: beside the swatch slides on X, above/below on Y. */
type Placement = { left: number; top: number; slide: { x: number; y: number } };
const UNPLACED_SLIDE = { x: 8, y: 0 };

/** Sits in the Accent Color row beside the swatch, vertically centered on it; falls back below or above. */
function placeBeside(t: DOMRect, p: DOMRect): Placement {
  const spaceLeft = t.left - PAD;
  const spaceRight = window.innerWidth - t.right - PAD;
  const top = t.top + t.height / 2 - p.height / 2;
  const leftSide = { left: t.left - p.width - GAP, top, slide: { x: 8, y: 0 } };
  const rightSide = { left: t.right + GAP, top, slide: { x: -8, y: 0 } };
  let at: Placement;
  if (spaceLeft >= p.width + GAP || (spaceLeft >= spaceRight && spaceLeft >= p.width * 0.7)) {
    at = leftSide.left < PAD ? rightSide : leftSide;
  } else if (spaceRight >= p.width + GAP) {
    at = rightSide;
  } else {
    const spaceBelow = window.innerHeight - t.bottom - PAD;
    const below = spaceBelow >= p.height + GAP || spaceBelow >= t.top - PAD;
    at = {
      left: t.right - p.width,
      top: below ? t.bottom + GAP : t.top - p.height - GAP,
      slide: { x: 0, y: below ? 8 : -8 },
    };
  }
  return {
    ...at,
    left: clamp(at.left, PAD, window.innerWidth - p.width - PAD),
    top: clamp(at.top, PAD, window.innerHeight - p.height - PAD),
  };
}

type AccentColorPickerProps = {
  value: string;
  onChange: (hex: string) => void;
};

export function AccentColorPicker({ value, onChange }: AccentColorPickerProps) {
  const safeValue = parseHex(value) ?? DEFAULT_ACCENT;
  const [open, setOpen] = useState(false);
  // Local, not derived from `value`: a hex cannot hold the hue once saturation or brightness hits zero.
  const [hsv, setHsv] = useState(() => hexToHsv(safeValue));
  /** Partly typed hex; null shows the committed color. */
  const [draft, setDraft] = useState<string | null>(null);
  const [at, setAt] = useState<Placement | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const labelId = useId();

  const hex = hsvToHex(hsv);
  const isDefault = hex === DEFAULT_ACCENT;
  const slide = at?.slide ?? UNPLACED_SLIDE;

  const commit = (next: Hsv) => {
    setHsv(next);
    setDraft(null);
    onChange(hsvToHex(next));
  };
  const commitHex = (raw: string) => {
    const parsed = parseHex(raw);
    if (parsed) commit(hexToHsv(parsed));
  };
  const toggle = () => {
    if (!open) setHsv(hexToHsv(safeValue));
    setOpen(!open);
  };

  usePopoverDismiss(open, () => setOpen(false), [panelRef, triggerRef]);

  useLayoutEffect(() => {
    const t = triggerRef.current;
    const p = panelRef.current;
    setAt(open && t && p ? placeBeside(t.getBoundingClientRect(), p.getBoundingClientRect()) : null);
  }, [open, isDefault]);

  const pickEyedrop = () =>
    EyeDropper &&
    void new EyeDropper().open().then(
      (r) => commitHex(r.sRGBHex),
      () => {}, // cancelled
    );

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? labelId : undefined}
        aria-label="Pick accent color"
        onClick={toggle}
        className={cn(
          "rounded-2xl border border-white/5 bg-[color:var(--rf-set-field,#261d18)] p-1.5 transition-colors",
          "hover:bg-[color:var(--rf-field-raised)]",
          open && "bg-[color:var(--rf-field-raised)]",
        )}
      >
        <span className="block h-10 w-10 rounded-xl border border-white/10" style={{ backgroundColor: safeValue }} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open ? (
              <motion.div
                ref={panelRef}
                id={labelId}
                role="dialog"
                aria-label="Accent color"
                initial={{ opacity: 0, ...slide, scale: 0.98 }}
                animate={at ? { opacity: 1, x: 0, y: 0, scale: 1 } : { opacity: 0, ...slide, scale: 0.98 }}
                exit={{ opacity: 0, x: slide.x * 0.75, y: slide.y * 0.75, scale: 0.98 }}
                transition={motionDuration(reduceMotion, overlayPanelTransition)}
                style={{ left: at?.left ?? 0, top: at?.top ?? 0 }}
                className={cn(
                  "fixed w-[248px] rounded-[20px] bg-[color:var(--rf-surface)] p-2.5 shadow-float",
                  OVERLAY_Z_CLASS.menus,
                )}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div className="flex flex-col gap-2.5">
                  <div
                    role="slider"
                    aria-label="Saturation and brightness"
                    aria-valuetext={`${Math.round(hsv.s * 100)}% sat, ${Math.round(hsv.v * 100)}% bright`}
                    tabIndex={0}
                    onPointerDown={(e) => startAreaDrag(e, (s, y) => commit({ h: hsv.h, s, v: 1 - y }))}
                    className="rf-sv-field relative h-[112px] w-full cursor-crosshair touch-none overflow-hidden rounded-[14px]"
                    style={{ backgroundColor: hueHex(hsv.h) }}
                  >
                    <span
                      className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_1px_4px_rgba(0,0,0,0.45)]"
                      style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: hex }}
                    />
                  </div>

                  <div
                    role="slider"
                    aria-label="Hue"
                    aria-valuemin={0}
                    aria-valuemax={360}
                    aria-valuenow={Math.round(hsv.h)}
                    tabIndex={0}
                    onPointerDown={(e) => startAreaDrag(e, (x) => commit({ ...hsv, h: x * 360 }))}
                    className="rf-hue-track relative h-3 w-full cursor-ew-resize touch-none rounded-full"
                  >
                    <span
                      className="pointer-events-none absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[color:var(--rf-surface)] shadow-[0_1px_3px_rgba(0,0,0,0.5)]"
                      style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: hueHex(hsv.h) }}
                    />
                  </div>

                  <div className="flex items-center gap-2">
                    {EyeDropper ? (
                      <button
                        type="button"
                        aria-label="Sample color from screen"
                        onClick={pickEyedrop}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[color:var(--rf-surface-deep)] text-stone-400 transition-colors hover:bg-[color:var(--rf-field-raised)] hover:text-stone-200"
                      >
                        <Pipette className="h-3.5 w-3.5" strokeWidth={2} />
                      </button>
                    ) : null}

                    <div className="flex h-9 min-w-0 flex-1 items-center gap-1.5 rounded-[12px] bg-[color:var(--rf-surface-deep)] px-3">
                      <span className="text-[11px] font-semibold text-stone-500">#</span>
                      <input
                        value={draft ?? hex.slice(1)}
                        spellCheck={false}
                        aria-label="Hex color"
                        maxLength={6}
                        onChange={(e) => {
                          const next = e.target.value.replace(/[^0-9a-fA-F]/g, "").slice(0, 6);
                          if (next.length === 6) commitHex(next);
                          else setDraft(next);
                        }}
                        onBlur={() => setDraft(null)}
                        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                        className="min-w-0 flex-1 bg-transparent font-mono text-[12px] font-semibold uppercase tracking-wider text-stone-200 outline-none"
                      />
                    </div>

                    <span
                      className="h-9 w-9 shrink-0 rounded-[12px] border border-white/10"
                      style={{ backgroundColor: hex }}
                      aria-hidden
                    />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        aria-label={`Preset ${preset}`}
                        aria-pressed={hex === preset}
                        onClick={() => commitHex(preset)}
                        className={cn(
                          "h-7 w-7 rounded-full border transition-transform active:scale-95",
                          hex === preset ? "scale-105 border-stone-100" : "border-white/10 hover:border-white/25",
                        )}
                        style={{ backgroundColor: preset }}
                      />
                    ))}
                  </div>

                  {!isDefault ? (
                    <SettingsButton onClick={() => commitHex(DEFAULT_ACCENT)} className="gap-1.5 self-start">
                      <RotateCcw size={13} className="text-stone-400" />
                      Default
                    </SettingsButton>
                  ) : null}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
