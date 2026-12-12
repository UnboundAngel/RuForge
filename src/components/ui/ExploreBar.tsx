import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, Link2, Loader2, X } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { motionDuration, pageFadeTransition } from "@/lib/overlayMotion";
import { readSystemClipboardText } from "@/downloaderClipboardYoutube";

/** The strip under an Explore webview: Music on its red palette, video mode on the user's accent. */
type ExploreBarTheme = "music" | "video";

export const EXPLORE_BAR_BTN =
  "h-8 px-2.5 flex items-center justify-center gap-1.5 rounded-lg text-xs font-medium transition-colors hover:bg-white/8 shrink-0 select-none";

const THEME = {
  music: {
    row: "h-[var(--music-explore-bar-height)] text-[color:var(--music-text-secondary)]",
    accent: "text-[color:var(--music-accent)]",
    input: "text-[color:var(--music-text-primary)]",
    anchor: "rf-music-tooltip-anchor",
  },
  video: {
    row: "h-11 text-stone-400",
    accent: "text-[color:var(--accent)]",
    input: "text-stone-100 placeholder:text-stone-500",
    anchor: "",
  },
} as const;

type FrameProps = {
  theme: ExploreBarTheme;
  label: string;
  /** The paste form while pasting; the row's buttons otherwise. */
  paste: ReactNode | null;
  children: ReactNode;
  className?: string;
};

export function ExploreBarFrame({ theme, label, paste, children, className }: FrameProps) {
  const reduce = useReducedMotion();
  const t = THEME[theme];
  const swap = motionDuration(reduce, pageFadeTransition);
  return (
    <div className={cn("flex w-full min-w-0 shrink-0 flex-col", className)}>
      {!paste && (
        <span className={cn("truncate px-3 pt-1.5 pb-0.5 text-[10px] font-medium", t.accent)}>{label}</span>
      )}
      <div className={cn("flex w-full min-w-0 shrink-0 items-center gap-0.5 overflow-x-auto px-2", t.row)}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={paste ? "paste" : "buttons"}
            initial={{ opacity: 0, y: paste ? 4 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: paste ? 4 : -4 }}
            transition={swap}
            className="flex min-w-0 flex-1 items-center gap-0.5"
          >
            {paste ?? children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

type PasteFormProps = {
  theme: ExploreBarTheme;
  placeholder: string;
  resolve: (raw: string) => string | null;
  onResolved: (url: string) => void;
  onCancel: () => void;
};

/** Mounting it is the paste action: a usable link already on the clipboard goes straight through. */
export function ExploreBarPasteForm({ theme, placeholder, resolve, onResolved, onCancel }: PasteFormProps) {
  const t = THEME[theme];
  const [value, setValue] = useState("");
  const [checking, setChecking] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const latest = useRef({ resolve, onResolved });
  latest.current = { resolve, onResolved };

  useEffect(() => {
    let cancelled = false;
    void readSystemClipboardText().then((text) => {
      if (cancelled) return;
      const resolved = latest.current.resolve(text.trim());
      if (resolved) {
        latest.current.onResolved(resolved);
        return;
      }
      setChecking(false);
      inputRef.current?.focus();
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolvedValue = resolve(value.trim());
  const LeadIcon = checking ? Loader2 : Link2;

  return (
    <>
      <button type="button" onClick={onCancel} className={cn(EXPLORE_BAR_BTN, "gap-1", t.anchor)} data-tooltip="Cancel">
        <X size={14} />
        <span>Cancel</span>
      </button>
      <form
        className="flex min-w-0 flex-1 items-center gap-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (resolvedValue) onResolved(resolvedValue);
        }}
      >
        <div className="relative flex min-w-0 flex-1 items-center rounded-lg border border-white/10 bg-white/[0.07]">
          <LeadIcon size={13} className={cn("absolute left-2.5 shrink-0", t.accent, checking && "animate-spin")} />
          <input
            ref={inputRef}
            type="url"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={placeholder}
            className={cn("w-full truncate bg-transparent py-1.5 pl-8 pr-2 text-xs outline-none", t.input)}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <button
          type="submit"
          disabled={!resolvedValue}
          className={cn(EXPLORE_BAR_BTN, t.accent, t.anchor, "disabled:cursor-default disabled:opacity-40")}
          data-tooltip="Open link"
        >
          <ArrowRight size={15} />
        </button>
      </form>
    </>
  );
}
