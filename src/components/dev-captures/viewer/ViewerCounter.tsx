import { ChevronLeft, ChevronRight } from "lucide-react";
import { viewerShortcut } from "./viewerKeymap";

type Props = { index: number; total: number; onNav: (to: number) => void };

/** "n of N" with chevrons; the ends do not wrap. */
export function ViewerCounter({ index, total, onNav }: Props) {
  return (
    <div className="rf-capture-viewer-pill absolute bottom-6 left-1/2 flex h-9 -translate-x-1/2 items-center px-1">
      <button
        type="button"
        className="rf-capture-viewer-chevron"
        aria-label="Previous shot"
        data-tooltip="Previous"
        data-tooltip-shortcut={viewerShortcut("prev")}
        disabled={index <= 0}
        onClick={() => onNav(index - 1)}
      >
        <ChevronLeft size={18} strokeWidth={2} />
      </button>
      <span className="px-2 text-[13px] font-medium tabular-nums text-stone-100" aria-live="polite">
        {index + 1} of {total}
      </span>
      <button
        type="button"
        className="rf-capture-viewer-chevron"
        aria-label="Next shot"
        data-tooltip="Next"
        data-tooltip-shortcut={viewerShortcut("next")}
        disabled={index >= total - 1}
        onClick={() => onNav(index + 1)}
      >
        <ChevronRight size={18} strokeWidth={2} />
      </button>
    </div>
  );
}
