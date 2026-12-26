import type { ReactNode } from "react";
import { ChevronLeft } from "@/components/icons/blade/icons";

/** Top of a drill-in page: the way back, named after where you are, with an optional control at the end. */
export function PlayerMenuPageHeader({ title, onBack, end }: { title: string; onBack: () => void; end?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 pb-1 pr-1.5">
      <button
        type="button"
        onClick={onBack}
        aria-label={`Back from ${title}`}
        className="flex h-7 min-w-0 flex-1 items-center gap-1.5 rounded-md px-1.5 text-left text-[12px] font-semibold text-white transition-colors duration-100 hover:bg-white/[0.07]"
      >
        <ChevronLeft size={14} className="shrink-0 text-white/55" aria-hidden />
        <span className="truncate">{title}</span>
      </button>
      {end}
    </div>
  );
}
