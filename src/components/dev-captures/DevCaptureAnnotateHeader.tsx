import type { CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import type { DevCaptureAnnotateTool } from "../../lib/devCapturesTypes";

const TOOL_BUTTON =
  "px-3 py-1.5 rounded-lg text-[10px] font-black tracking-widest border transition-colors active:scale-95";
const TOOL_ACTIVE =
  "bg-[color:var(--accent)] text-[#1D1613] border-[color:var(--accent)]";
const TOOL_IDLE = "bg-[#1D1613] text-stone-400 border-white/10 hover:text-stone-200";

const noDragStyle = { WebkitAppRegion: "no-drag" } as CSSProperties;

/** Matches main-window `WindowControls` cluster width so annotate chrome does not sit under maximize. */
const WINDOW_CONTROLS_RESERVE_PX = 148;

const TOOLS: { id: DevCaptureAnnotateTool; label: string }[] = [
  { id: "select", label: "SELECT" },
  { id: "line", label: "LINE" },
  { id: "arrow", label: "ARROW" },
  { id: "box", label: "BOX" },
  { id: "text", label: "TEXT" },
  { id: "pin", label: "PIN" },
];

export function DevCaptureAnnotateHeader({
  name,
  copiedName,
  onCopyName,
  tool,
  onToolChange,
}: {
  name: string;
  copiedName: boolean;
  onCopyName: () => void;
  tool: DevCaptureAnnotateTool;
  onToolChange: (tool: DevCaptureAnnotateTool) => void;
}) {
  return (
    <>
      <div
        className="fixed top-0 inset-x-0 z-[401] flex h-[var(--rf-titlebar-h)] items-center gap-2 bg-[#110D0B] pl-5"
        style={{ paddingRight: WINDOW_CONTROLS_RESERVE_PX + 20 }}
      >
        <div
          className="absolute inset-0"
          style={{ paddingRight: WINDOW_CONTROLS_RESERVE_PX }}
          data-tauri-drag-region
        />
        <div
          className="relative z-10 w-[min(34%,20rem)] shrink-0 min-w-0"
          style={noDragStyle}
        >
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone-500">
            Bug screenshots
          </p>
          <button
            type="button"
            onClick={onCopyName}
            className="block min-w-0 max-w-full text-left"
          >
            <div className="h-5 overflow-hidden">
              <AnimatePresence mode="wait" initial={false}>
                {copiedName ? (
                  <motion.span
                    key="copied-toast"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="flex items-center gap-1 text-sm font-medium leading-5 text-[color:var(--accent)]"
                  >
                    <Check size={14} strokeWidth={2.5} className="shrink-0" />
                    copied
                  </motion.span>
                ) : (
                  <motion.span
                    key="filename"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="block truncate text-sm font-medium leading-5 text-stone-200 hover:text-stone-50"
                  >
                    {name}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </button>
        </div>
        <div className="relative z-10 min-w-0 flex-1" data-tauri-drag-region />
        <div
          className="relative z-10 flex shrink-0 items-center gap-1.5"
          style={noDragStyle}
        >
          {TOOLS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onToolChange(t.id)}
              className={`${TOOL_BUTTON} ${tool === t.id ? TOOL_ACTIVE : TOOL_IDLE}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div
        className="fixed top-0 right-0 z-[405] h-[var(--rf-titlebar-h)] bg-[#110D0B] pointer-events-auto"
        style={{ width: WINDOW_CONTROLS_RESERVE_PX }}
        aria-hidden
      />
    </>
  );
}
